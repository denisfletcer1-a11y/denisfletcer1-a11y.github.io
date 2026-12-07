<?php
// Серверная часть сайта «Славянская плитка»: панель управления и приём заявок.
// Нужно: PHP 7.4+ с pdo_sqlite (есть на Спринтхосте). Настройки — api/config.php (образец: config.sample.php).
//
// Где что лежит:
//   data/site.db          — пользователи панели и заявки (папка закрыта от посетителей .htaccess)
//   data/leads/           — фото, приложенные к заявкам (тоже закрыто, отдаются только после входа)
//   content/admin.json    — правки товаров, цен и контактов из панели
//   content/admin.js      — то же для страниц сайта (window.SP_ADMIN = …), подключается перед js/data.js
//   content/uploads/      — фото товаров, загруженные в панели
declare(strict_types=1);

$cfgFile = __DIR__ . '/config.php';
if (!is_file($cfgFile)) { http_response_code(500); header('Content-Type: application/json; charset=utf-8'); echo '{"ok":false,"error":"Нет api/config.php"}'; exit; }
$CFG = require $cfgFile;
$CFG += [
    'init_login' => 'admin', 'init_pass' => '', 'notify_email' => '', 'mail_from' => '',
    'tg_token' => '', 'tg_chat' => '', 'site_url' => '', 'site_name' => 'Славянская плитка',
];

define('ROOT', dirname(__DIR__));
define('DATA', ROOT . '/data');
define('CONTENT', ROOT . '/content');
define('MAX_BODY', 80 * 1024 * 1024);          // общий размер запроса (фото, документы и видео в base64)
define('MAX_IMAGE', 8 * 1024 * 1024);          // одно фото

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

function out(array $a, int $code = 200): void { http_response_code($code); echo json_encode($a, JSON_UNESCAPED_UNICODE); exit; }
function fail(string $msg, int $code = 400): void { out(['ok' => false, 'error' => $msg], $code); }
function ip(): string { return substr((string)($_SERVER['REMOTE_ADDR'] ?? ''), 0, 64); }
function now(): string { return date('Y-m-d H:i:s'); }

function ensureDirs(): void {
    foreach ([DATA, DATA . '/leads', CONTENT, CONTENT . '/uploads'] as $d) if (!is_dir($d)) @mkdir($d, 0755, true);
    if (!is_file(DATA . '/.htaccess')) @file_put_contents(DATA . '/.htaccess', "Require all denied\n<IfModule !mod_authz_core.c>\n  Deny from all\n</IfModule>\n");
    if (!is_file(CONTENT . '/admin.js')) writeContent(['edits' => new stdClass(), 'added' => [], 'settings' => null]);
}

function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    $pdo = new PDO('sqlite:' . DATA . '/site.db', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
    $pdo->exec('PRAGMA busy_timeout = 5000');
    $pdo->exec('CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, login TEXT UNIQUE NOT NULL, hash TEXT NOT NULL, changed TEXT)');
    $pdo->exec('CREATE TABLE IF NOT EXISTS leads (id INTEGER PRIMARY KEY, created TEXT, source TEXT, name TEXT, phone TEXT, comment TEXT, summary TEXT, page TEXT, file TEXT, status TEXT DEFAULT "new", ip TEXT)');
    $pdo->exec('CREATE TABLE IF NOT EXISTS hits (ip TEXT, kind TEXT, t INTEGER)');
    return $pdo;
}

// ---------- защита от перебора и спама ----------
function hits(string $kind, int $sec): int {
    $st = db()->prepare('SELECT COUNT(*) FROM hits WHERE ip = ? AND kind = ? AND t > ?');
    $st->execute([ip(), $kind, time() - $sec]);
    return (int)$st->fetchColumn();
}
function hit(string $kind): void {
    db()->prepare('INSERT INTO hits (ip, kind, t) VALUES (?, ?, ?)')->execute([ip(), $kind, time()]);
    if (mt_rand(1, 50) === 1) db()->prepare('DELETE FROM hits WHERE t < ?')->execute([time() - 86400]);
}

// ---------- вход ----------
function startSession(): void {
    if (session_status() === PHP_SESSION_ACTIVE) return;
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    session_name('spadm');
    session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'secure' => $https, 'httponly' => true, 'samesite' => 'Strict']);
    session_start();
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(16));
}
function seedUser(array $CFG): void {
    if ((int)db()->query('SELECT COUNT(*) FROM users')->fetchColumn() > 0) return;
    if (strlen((string)$CFG['init_pass']) < 8) fail('В api/config.php не задан начальный пароль (init_pass, от 8 символов).', 500);
    db()->prepare('INSERT INTO users (login, hash, changed) VALUES (?, ?, ?)')
        ->execute([$CFG['init_login'], password_hash($CFG['init_pass'], PASSWORD_DEFAULT), now()]);
}
function user(): ?array {
    if (empty($_SESSION['uid'])) return null;
    $st = db()->prepare('SELECT id, login, hash FROM users WHERE id = ?');
    $st->execute([$_SESSION['uid']]);
    $u = $st->fetch();
    // пароль сменили в другом окне — старые входы перестают работать
    if (!$u || ($_SESSION['hv'] ?? '') !== substr(hash('sha256', $u['hash']), 0, 16)) return null;
    return $u;
}
function needUser(): array {
    $u = user();
    if (!$u) fail('Нужно войти заново', 401);
    if ($_SERVER['REQUEST_METHOD'] !== 'GET' && !hash_equals($_SESSION['csrf'], (string)($_SERVER['HTTP_X_CSRF'] ?? ''))) fail('Обновите страницу и повторите', 403);
    return $u;
}
function body(): array {
    $len = (int)($_SERVER['CONTENT_LENGTH'] ?? 0);
    if ($len > MAX_BODY) fail('Слишком большой объём данных', 413);
    $j = json_decode((string)file_get_contents('php://input'), true);
    return is_array($j) ? $j : [];
}

// ---------- картинки из base64 ----------
function saveImage(string $dataUrl, string $dir, string $urlPrefix): ?string {
    if (!preg_match('#^data:image/(jpeg|png|webp);base64,(.+)$#s', $dataUrl, $m)) return null;
    $bin = base64_decode($m[2], true);
    if ($bin === false || strlen($bin) > MAX_IMAGE) return null;
    $info = @getimagesizefromstring($bin);
    $ext = [IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png', IMAGETYPE_WEBP => 'webp'][$info[2] ?? 0] ?? null;
    if (!$ext) return null;
    $name = substr(sha1($bin), 0, 20) . '.' . $ext;
    if (!is_file("$dir/$name")) file_put_contents("$dir/$name", $bin, LOCK_EX);
    return $urlPrefix . $name;
}
// документы: PDF, Word, Excel — проверяем по сигнатуре файла, не по названию
// Документы для скачивания: любой распространённый тип. Расширение берём из имени файла,
// а содержимое сверяем с этим типом, чтобы под видом документа нельзя было загрузить программу или скрипт.
function docSignatureOk(string $ext, string $bin): bool {
    $h = substr($bin, 0, 16);
    $zip = strncmp($h, "PK\x03\x04", 4) === 0 || strncmp($h, "PK\x05\x06", 4) === 0;
    $ole = strncmp($h, "\xD0\xCF\x11\xE0\xA1\xB1\x1A\xE1", 8) === 0;
    switch ($ext) {
        case 'pdf': return strncmp($h, '%PDF', 4) === 0;
        case 'docx': case 'xlsx': case 'pptx': case 'odt': case 'ods': case 'odp': case 'zip': return $zip;
        case 'doc': case 'xls': case 'ppt': return $ole;
        case 'rtf': return strncmp($h, '{\rtf', 5) === 0;
        case 'rar': return strncmp($h, 'Rar!', 4) === 0;
        case '7z': return strncmp($h, "7z\xBC\xAF\x27\x1C", 6) === 0;
        case 'djvu': return strncmp($h, 'AT&TFORM', 8) === 0;
        case 'tif': case 'tiff': return strncmp($h, "II*\0", 4) === 0 || strncmp($h, "MM\0*", 4) === 0;
        case 'jpg': case 'jpeg': return strncmp($h, "\xFF\xD8\xFF", 3) === 0;
        case 'png': return strncmp($h, "\x89PNG", 4) === 0;
        case 'mp4': case 'm4v': case 'mov': return substr($h, 4, 4) === 'ftyp';
        case 'webm': return strncmp($h, "\x1A\x45\xDF\xA3", 4) === 0;
        case 'txt': case 'csv': return strpos($bin, "\0") === false && stripos($bin, '<?php') === false;
    }
    return false;
}
function saveDoc(string $dataUrl): ?string {
    if (!preg_match('#^data:([\w./+-]*);(?:name=([^;]*);)?base64,(.+)$#s', $dataUrl, $m)) return null;
    $orig = urldecode((string)($m[2] ?? ''));
    $bin = base64_decode($m[3], true);
    if ($bin === false || strlen($bin) > 50 * 1024 * 1024) { $GLOBALS['rejected'][] = ($orig ?: 'файл') . ' (больше 50 МБ)'; return null; }
    $ext = strtolower(pathinfo($orig, PATHINFO_EXTENSION));
    if ($ext === 'jpeg') $ext = 'jpg';
    if ($ext === 'tiff') $ext = 'tif';
    if (!docSignatureOk($ext, $bin)) {
        // имени нет или оно не совпадает с содержимым — пробуем узнать тип по самому файлу
        $ext = null;
        foreach (['pdf', 'docx', 'doc', 'rtf', 'rar', '7z', 'djvu', 'tif', 'jpg', 'png', 'mp4', 'webm'] as $try) if (docSignatureOk($try, $bin)) { $ext = $try; break; }
        if (!$ext) { $GLOBALS['rejected'][] = $orig ?: 'файл'; return null; }
    }
    $dir = CONTENT . '/files';
    if (!is_dir($dir)) @mkdir($dir, 0755, true);
    $base = preg_replace('/[^a-z0-9_-]+/i', '-', translit($orig)) ?: 'document';
    $name = trim(substr($base, 0, 50), '-') . '-' . substr(sha1($bin), 0, 8) . '.' . $ext;
    if (!is_file("$dir/$name")) file_put_contents("$dir/$name", $bin, LOCK_EX);
    return 'content/files/' . $name;
}
function translit(string $s): string {
    $s = preg_replace('/\.[a-z0-9]{2,5}$/i', '', $s);
    $map = ['а'=>'a','б'=>'b','в'=>'v','г'=>'g','д'=>'d','е'=>'e','ё'=>'e','ж'=>'zh','з'=>'z','и'=>'i','й'=>'j','к'=>'k','л'=>'l','м'=>'m','н'=>'n','о'=>'o','п'=>'p','р'=>'r','с'=>'s','т'=>'t','у'=>'u','ф'=>'f','х'=>'h','ц'=>'c','ч'=>'ch','ш'=>'sh','щ'=>'sch','ъ'=>'','ы'=>'y','ь'=>'','э'=>'e','ю'=>'yu','я'=>'ya'];
    return strtr(mb_strtolower($s), $map);
}
// все data:-картинки и документы внутри правок → файлы в content/uploads и content/files, в JSON остаётся путь
function extractImages(&$v): void {
    if (is_array($v)) { foreach ($v as &$x) extractImages($x); unset($x); return; }
    if (!is_string($v) || strncmp($v, 'data:', 5) !== 0) return;
    if (strncmp($v, 'data:image/', 11) === 0) { $img = saveImage($v, CONTENT . '/uploads', 'content/uploads/'); if ($img) { $v = $img; return; } }   // TIFF и др. — как документ
    $v = saveDoc($v) ?? '';
}

function writeContent($adm): void {
    $json = json_encode($adm, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $js = "window.SP_ADMIN = " . json_encode($adm, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP) . ";\n";
    foreach (['admin.json' => $json, 'admin.js' => $js] as $f => $txt) {
        $tmp = CONTENT . "/.$f." . bin2hex(random_bytes(4));
        file_put_contents($tmp, $txt, LOCK_EX);
        rename($tmp, CONTENT . "/$f");
    }
}
function readContent(): array {
    $j = @json_decode((string)@file_get_contents(CONTENT . '/admin.json'), true);
    return is_array($j) ? $j : ['edits' => new stdClass(), 'added' => [], 'settings' => null];
}

// ---------- уведомления о заявке ----------
function notify(array $CFG, array $lead, ?string $file): void {
    $settings = readContent()['settings'] ?? [];
    $to = $CFG['notify_email'] ?: ($settings['EMAIL'] ?? '');
    $lines = [
        'Новая заявка с сайта: ' . $lead['source'],
        'Имя: ' . ($lead['name'] ?: '—'),
        'Телефон: ' . $lead['phone'],
    ];
    if ($lead['summary'] !== '') $lines[] = "\n" . $lead['summary'];
    if ($lead['comment'] !== '') $lines[] = "\nКомментарий: " . $lead['comment'];
    if ($file) $lines[] = "\nК заявке приложено фото — смотрите в панели управления, раздел «Заявки».";
    if ($CFG['site_url']) $lines[] = "\nПанель управления: " . rtrim($CFG['site_url'], '/') . '/admin.html';
    $text = implode("\n", $lines);

    if ($to && filter_var($to, FILTER_VALIDATE_EMAIL)) {
        $from = $CFG['mail_from'] ?: ('noreply@' . preg_replace('/^www\./', '', (string)($_SERVER['HTTP_HOST'] ?? 'localhost')));
        $subj = '=?UTF-8?B?' . base64_encode('Заявка с сайта: ' . $lead['source'] . ', ' . $lead['phone']) . '?=';
        $hdr = "From: =?UTF-8?B?" . base64_encode($CFG['site_name']) . "?= <$from>\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: 8bit";
        @mail($to, $subj, $text, $hdr);
    }
    if ($CFG['tg_token'] && $CFG['tg_chat'] && function_exists('curl_init')) {
        $base = 'https://api.telegram.org/bot' . $CFG['tg_token'];
        $ch = curl_init();
        if ($file && is_file(DATA . '/leads/' . $file)) {
            curl_setopt_array($ch, [CURLOPT_URL => "$base/sendPhoto", CURLOPT_POSTFIELDS => ['chat_id' => $CFG['tg_chat'], 'caption' => mb_substr($text, 0, 1000), 'photo' => new CURLFile(DATA . '/leads/' . $file)]]);
        } else {
            curl_setopt_array($ch, [CURLOPT_URL => "$base/sendMessage", CURLOPT_POSTFIELDS => ['chat_id' => $CFG['tg_chat'], 'text' => $text]]);
        }
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 8]);
        @curl_exec($ch);
        curl_close($ch);
    }
}

function clean($v, int $max): string { return mb_substr(trim(str_replace("\0", '', (string)$v)), 0, $max); }

// =====================================================================
try {
    ensureDirs();
    $a = (string)($_GET['a'] ?? '');
    $method = $_SERVER['REQUEST_METHOD'];

    // ---------- заявка с сайта (без входа) ----------
    if ($a === 'lead') {
        if ($method !== 'POST') fail('Нужен POST', 405);
        $b = body();
        if (!empty($b['website'])) out(['ok' => true]);                 // ловушка для ботов
        if (hits('lead', 3600) >= 12) fail('Слишком много заявок. Позвоните нам, пожалуйста.', 429);
        $phone = preg_replace('/\D/', '', (string)($b['phone'] ?? ''));
        if (strlen($phone) !== 11) fail('Укажите телефон полностью.');
        $phone = '+7 ' . substr($phone, 1, 3) . ' ' . substr($phone, 4, 3) . '-' . substr($phone, 7, 2) . '-' . substr($phone, 9, 2);
        $lead = [
            'source' => clean($b['source'] ?? 'Заявка', 80) ?: 'Заявка',
            'name' => clean($b['name'] ?? '', 80),
            'phone' => $phone,
            'comment' => clean($b['comment'] ?? '', 2000),
            'summary' => clean($b['summary'] ?? '', 4000),
            'page' => clean($b['page'] ?? '', 300),
        ];
        $file = null;
        if (!empty($b['attach']) && is_string($b['attach'])) {
            $p = saveImage($b['attach'], DATA . '/leads', '');
            $file = $p ?: null;
        }
        hit('lead');
        db()->prepare('INSERT INTO leads (created, source, name, phone, comment, summary, page, file, status, ip) VALUES (?,?,?,?,?,?,?,?,?,?)')
            ->execute([now(), $lead['source'], $lead['name'], $lead['phone'], $lead['comment'], $lead['summary'], $lead['page'], $file, 'new', ip()]);
        notify($CFG, $lead, $file);
        out(['ok' => true]);
    }

    // ---------- всё остальное — панель управления ----------
    startSession();
    seedUser($CFG);

    switch ($a) {
        case 'me':
            $u = user();
            out(['ok' => true, 'server' => true, 'logged' => (bool)$u, 'login' => $u['login'] ?? null, 'csrf' => $_SESSION['csrf']]);

        case 'login':
            if ($method !== 'POST') fail('Нужен POST', 405);
            if (hits('login-fail', 900) >= 8) fail('Слишком много неудачных попыток. Подождите 15 минут.', 429);
            $b = body();
            $st = db()->prepare('SELECT id, login, hash FROM users WHERE login = ?');
            $st->execute([clean($b['login'] ?? '', 40)]);
            $u = $st->fetch();
            if (!$u || !password_verify((string)($b['pass'] ?? ''), $u['hash'])) { hit('login-fail'); usleep(400000); fail('Неверный логин или пароль', 401); }
            session_regenerate_id(true);
            $_SESSION['uid'] = $u['id'];
            $_SESSION['hv'] = substr(hash('sha256', $u['hash']), 0, 16);
            $_SESSION['csrf'] = bin2hex(random_bytes(16));
            out(['ok' => true, 'login' => $u['login'], 'csrf' => $_SESSION['csrf']]);

        case 'logout':
            $_SESSION = [];
            session_destroy();
            out(['ok' => true]);

        case 'passwd':
            $u = needUser();
            $b = body();
            if (!password_verify((string)($b['cur'] ?? ''), $u['hash'])) { hit('login-fail'); fail('Текущий пароль введён неверно.'); }
            $login = clean($b['login'] ?? '', 40);
            if (mb_strlen($login) < 3 || preg_match('/\s/u', $login)) fail('Логин — от 3 символов, без пробелов.');
            $pass = (string)($b['pass'] ?? '');
            if ($pass !== '' && mb_strlen($pass) < 8) fail('Новый пароль — не меньше 8 символов.');
            $hash = $pass !== '' ? password_hash($pass, PASSWORD_DEFAULT) : $u['hash'];
            db()->prepare('UPDATE users SET login = ?, hash = ?, changed = ? WHERE id = ?')->execute([$login, $hash, now(), $u['id']]);
            $_SESSION['hv'] = substr(hash('sha256', $hash), 0, 16);
            out(['ok' => true, 'login' => $login]);

        case 'save':
            needUser();
            if ($method !== 'POST') fail('Нужен POST', 405);
            $b = body();
            $adm = $b['adm'] ?? null;
            if (!is_array($adm)) fail('Нет данных');
            // что не прислали — оставляем как есть (панель шлёт товары/оформление/страницы, правка на сайте — тексты и картинки)
            $old = readContent();
            foreach (['edits', 'added', 'settings', 'texts', 'imgs', 'theme', 'pages', 'colors', 'zones'] as $k) if (!array_key_exists($k, $adm)) $adm[$k] = $old[$k] ?? null;
            $obj = fn($k) => is_array($adm[$k] ?? null) && $adm[$k] ? $adm[$k] : new stdClass();
            $adm = [
                'edits' => $obj('edits'),
                'added' => array_values(is_array($adm['added'] ?? null) ? $adm['added'] : []),
                'settings' => is_array($adm['settings'] ?? null) ? $adm['settings'] : null,
                'texts' => $obj('texts'),                 // правки текстов на страницах: ключ data-k → html
                'imgs' => $obj('imgs'),                   // замена картинок и фонов: ключ → путь
                'theme' => is_array($adm['theme'] ?? null) ? $adm['theme'] : null,
                'pages' => is_array($adm['pages'] ?? null) ? array_values($adm['pages']) : null,
                'colors' => is_array($adm['colors'] ?? null) ? $adm['colors'] : null,
                'zones' => is_array($adm['zones'] ?? null) && $adm['zones'] ? $adm['zones'] : null,   // блоки на обычных страницах
            ];
            if (is_array($adm['colors'])) {
                $adm['colors'] = [
                    'edits' => is_array($adm['colors']['edits'] ?? null) && $adm['colors']['edits'] ? $adm['colors']['edits'] : new stdClass(),
                    'added' => array_values(is_array($adm['colors']['added'] ?? null) ? $adm['colors']['added'] : []),
                ];
            }
            foreach (['edits', 'added', 'imgs', 'pages', 'colors', 'settings', 'zones'] as $k) extractImages($adm[$k]);
            writeContent($adm);
            out(['ok' => true, 'adm' => $adm, 'rejected' => $GLOBALS['rejected'] ?? []]);

        case 'leads':
            needUser();
            $rows = db()->query('SELECT id, created, source, name, phone, comment, summary, page, file, status FROM leads ORDER BY id DESC LIMIT 500')->fetchAll();
            $new = (int)db()->query("SELECT COUNT(*) FROM leads WHERE status = 'new'")->fetchColumn();
            out(['ok' => true, 'leads' => $rows, 'new' => $new]);

        case 'lead_set':
            needUser();
            $b = body();
            $id = (int)($b['id'] ?? 0);
            if (!empty($b['delete'])) {
                $st = db()->prepare('SELECT file FROM leads WHERE id = ?'); $st->execute([$id]);
                $f = $st->fetchColumn();
                db()->prepare('DELETE FROM leads WHERE id = ?')->execute([$id]);
                if ($f && is_file(DATA . '/leads/' . basename((string)$f))) @unlink(DATA . '/leads/' . basename((string)$f));
                out(['ok' => true]);
            }
            $status = in_array($b['status'] ?? '', ['new', 'work', 'done'], true) ? $b['status'] : 'new';
            db()->prepare('UPDATE leads SET status = ? WHERE id = ?')->execute([$status, $id]);
            out(['ok' => true]);

        case 'file':
            needUser();
            $st = db()->prepare('SELECT file FROM leads WHERE id = ?');
            $st->execute([(int)($_GET['id'] ?? 0)]);
            $f = basename((string)$st->fetchColumn());
            $path = DATA . '/leads/' . $f;
            if (!$f || !is_file($path)) fail('Файл не найден', 404);
            $types = ['jpg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp'];
            header('Content-Type: ' . ($types[pathinfo($f, PATHINFO_EXTENSION)] ?? 'application/octet-stream'));
            header('Content-Disposition: inline; filename="zayavka-' . (int)$_GET['id'] . '.' . pathinfo($f, PATHINFO_EXTENSION) . '"');
            readfile($path);
            exit;

        default:
            fail('Неизвестное действие', 404);
    }
} catch (Throwable $e) {
    error_log('[slavplitka api] ' . $e->getMessage());
    fail('Ошибка на сервере. Попробуйте ещё раз или напишите разработчику.', 500);
}
