<?php
// Copia a ~/domains/<tu-dominio>/fitness-private/config.php (FUERA de public_html).
return [
    'origin' => 'https://fitness.xn--cdigoweb-v3a.com',  // fitness.códigoweb.com en punycode, sin barra final
    'google_client_id' => 'XXXX.apps.googleusercontent.com',
    'spreadsheet_id' => 'ID_DE_LA_HOJA',
    'service_account_file' => __DIR__ . '/service-account.json',
    'allowed_emails' => ['tu-correo@gmail.com'],          // invitados (máximo 10)
    'secret' => 'CAMBIA: 64 caracteres aleatorios',       // openssl rand -hex 32
    'data_dir' => __DIR__ . '/data',
];
