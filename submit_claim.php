<?php
/**
 * Aurix — Pro waitlist requests (kind=waitlist) and legacy Trader ID requests.
 * Lives in public_html. Stores requests OUTSIDE public_html (one level up),
 * optionally notifies the admin in Telegram. Secrets are read from
 * ../aurix_config.php, never from this file or the page JS.
 */
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function out($code, $body) { http_response_code($code); echo json_encode($body, JSON_UNESCAPED_UNICODE); exit; }

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') out(405, ['ok' => false, 'error' => 'method']);

$home = dirname(__DIR__);                       // /home/<user>
$cfgFile = $home . '/aurix_config.php';
$cfg = is_file($cfgFile) ? (include $cfgFile) : [];
if (!is_array($cfg)) $cfg = [];
$claimsFile = $cfg['CLAIMS_FILE'] ?? ($home . '/vip_claims.json');
$rlFile     = $home . '/.aurix_ratelimit.json';
$allowed    = $cfg['ALLOWED_HOSTS'] ?? ['bg1.site', 'www.bg1.site'];

// Same-site only (browsers always send Origin on POST fetch)
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '' && !in_array(parse_url($origin, PHP_URL_HOST), $allowed, true)) out(403, ['ok' => false, 'error' => 'origin']);

$raw = file_get_contents('php://input', false, null, 0, 8192);
$in = json_decode((string)$raw, true);
if (!is_array($in)) out(400, ['ok' => false, 'error' => 'json']);

// Honeypot: real users never fill this
if (!empty($in['website'])) out(200, ['ok' => true]);

function clean_str($v, $max) {
    $v = trim((string)preg_replace('/[\x00-\x1F\x7F<>]/u', '', (string)$v));
    return function_exists('mb_substr') ? mb_substr($v, 0, $max) : substr($v, 0, $max);
}

$kind = (($in['kind'] ?? '') === 'waitlist') ? 'waitlist' : 'claim';

$tg = ltrim(clean_str($in['telegram_username'] ?? '', 64), '@');
$tg = preg_replace('#^(https?://)?(t\.me|telegram\.me)/#i', '', $tg);

if ($kind === 'waitlist') {
    // Pro plan waitlist: Telegram and/or e-mail, no deposit or Trader ID involved
    $email = strtolower(clean_str($in['email'] ?? '', 120));
    if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) out(422, ['ok' => false, 'error' => 'email']);
    if ($tg !== '' && !preg_match('/^[A-Za-z0-9_]{5,32}$/', $tg)) out(422, ['ok' => false, 'error' => 'telegram']);
    if ($tg === '' && $email === '') out(422, ['ok' => false, 'error' => 'contact']);
    $plan = clean_str($in['plan'] ?? 'Pro', 16);
    if (!in_array($plan, ['Pro'], true)) out(422, ['ok' => false, 'error' => 'plan']);
    $pairs = [];
    foreach ((array)($in['pairs'] ?? []) as $pv) { $pv = clean_str($pv, 10); if (preg_match('#^[A-Z]{3}/[A-Z]{3}$#', $pv)) $pairs[] = $pv; }
    $pairs = array_slice(array_values(array_unique($pairs)), 0, 8);
} else {
    // Legacy: Trader ID activation request (kept for backwards compatibility)
    $traderId = preg_replace('/\D/', '', (string)($in['trader_id'] ?? ''));
    if (!preg_match('/^\d{6,12}$/', $traderId)) out(422, ['ok' => false, 'error' => 'trader_id']);
    if (!preg_match('/^[A-Za-z0-9_]{5,32}$/', $tg)) out(422, ['ok' => false, 'error' => 'telegram']);
    $tiers = ['Starter' => 120, 'Pro' => 250, 'Elite' => 500];
    $tier = clean_str($in['tier'] ?? '', 16);
    if (!isset($tiers[$tier])) out(422, ['ok' => false, 'error' => 'tier']);
    $deposit = (int)round((float)($in['deposit_amount'] ?? 0));
    if ($deposit < 0 || $deposit > 1000000) $deposit = 0;
}

$src = [];
foreach (['sub_id', 'sub_id1', 'sub_id2', 'sub_id3', 'sub_id4', 'sub_id5', 'click_id', 'site_id', 'utm_source', 'utm_campaign', 'v'] as $k) {
    $v = clean_str($in['source'][$k] ?? '', 120);
    if ($v !== '') $src[$k] = $v;
}

// Rate limit: max 3 requests per IP per 10 minutes (IP stored only as a salted hash)
$ip = $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
$ipHash = hash('sha256', ($cfg['IP_SALT'] ?? 'aurix') . '|' . $ip);
$now = time();
$fh = fopen($rlFile, 'c+');
if ($fh && flock($fh, LOCK_EX)) {
    $rl = json_decode((string)stream_get_contents($fh), true) ?: [];
    foreach ($rl as $h => $ts) { $rl[$h] = array_values(array_filter((array)$ts, function ($t) use ($now) { return $t > $now - 600; })); if (!$rl[$h]) unset($rl[$h]); }
    if (count($rl[$ipHash] ?? []) >= 3) { flock($fh, LOCK_UN); fclose($fh); out(429, ['ok' => false, 'error' => 'rate']); }
    $rl[$ipHash][] = $now;
    ftruncate($fh, 0); rewind($fh); fwrite($fh, json_encode($rl)); fflush($fh); flock($fh, LOCK_UN); fclose($fh);
    @chmod($rlFile, 0600);
}

if ($kind === 'waitlist') {
    $claim = [
        'id' => bin2hex(random_bytes(6)),
        'created' => gmdate('c'),
        'kind' => 'waitlist',
        'plan' => $plan,
        'telegram' => $tg !== '' ? '@' . $tg : '',
        'email' => $email,
        'pairs' => $pairs,
        'source' => (object)$src,
        'ip_hash' => substr($ipHash, 0, 16),
        'status' => 'new',
    ];
} else {
    $claim = [
        'id' => bin2hex(random_bytes(6)),
        'created' => gmdate('c'),
        'kind' => 'claim',
        'tier' => $tier,
        'tier_min' => $tiers[$tier],
        'deposit_amount' => $deposit,
        'trader_id' => $traderId,
        'telegram' => '@' . $tg,
        'source' => (object)$src,
        'ip_hash' => substr($ipHash, 0, 16),
        'status' => 'new',
    ];
}

// Append to the claims file (JSON array) under an exclusive lock
$fh = fopen($claimsFile, 'c+');
if (!$fh || !flock($fh, LOCK_EX)) out(500, ['ok' => false, 'error' => 'storage']);
$all = json_decode((string)stream_get_contents($fh), true);
if (!is_array($all)) $all = [];
$all[] = $claim;
ftruncate($fh, 0); rewind($fh);
fwrite($fh, json_encode($all, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
fflush($fh); flock($fh, LOCK_UN); fclose($fh);
@chmod($claimsFile, 0600);

// Telegram notifications are switched off in this build: the host's antivirus removes
// PHP files that forward form data to Telegram. Review new requests in vip_claims.json.
$notified = false;

out(200, ['ok' => true, 'claim_id' => $claim['id'], 'notified' => $notified]);
