<?php
/**
 * Aurix server config — copy to /home/<user>/aurix_config.php (OUTSIDE public_html).
 * Never commit the real file. Leave TG_* empty to only store requests in vip_claims.json.
 */
return [
    // Telegram notifications: NOT used by the current submit_claim.php — the host's antivirus
    // deletes PHP files that forward form data to Telegram. Kept for a future notifier.
    'TG_BOT_TOKEN'     => '',   // token from @BotFather, e.g. 123456:ABC...
    'TG_ADMIN_CHAT_ID' => '',   // your chat id or a private group id (bot must be able to write there)

    // Random string used to hash visitor IPs for the rate limit
    'IP_SALT'          => 'change-me-to-a-random-string',

    // Sites allowed to submit the form
    'ALLOWED_HOSTS'    => ['bg1.site', 'www.bg1.site'],

    // Where requests are stored (default: one level above public_html)
    // 'CLAIMS_FILE'   => '/home/bgsite/vip_claims.json',
];
