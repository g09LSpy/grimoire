# Makes the key that signs the Android app. Run it in Windows PowerShell on your own computer. Nothing is sent anywhere.
# The secret line goes to the clipboard and to a file in Documents. The fingerprint is public and belongs in
# src-tauri/android-certificate.sha256.
param([string]$Folder = [Environment]::GetFolderPath('MyDocuments'), [switch]$NoClipboard)
$ErrorActionPreference = 'Stop'
$file = Join-Path $Folder 'Grimoire-Android-key.txt'
if (Test-Path $file) { throw "There is a key already: $file. Phones only accept updates made with that one, so keep it." }
$rsa = [Security.Cryptography.RSA]::Create()
$rsa.KeySize = 3072
$name = [Security.Cryptography.X509Certificates.X500DistinguishedName]::new('CN=Grimoire')
$request = [Security.Cryptography.X509Certificates.CertificateRequest]::new($name, $rsa,
  [Security.Cryptography.HashAlgorithmName]::SHA256, [Security.Cryptography.RSASignaturePadding]::Pkcs1)
$certificate = $request.CreateSelfSigned([DateTimeOffset]::Now.AddDays(-1), [DateTimeOffset]::Now.AddYears(40))
$bytes = New-Object byte[] 24
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$password = -join ($bytes | ForEach-Object { $_.ToString('x2') })
$store = [Convert]::ToBase64String($certificate.Export([Security.Cryptography.X509Certificates.X509ContentType]::Pfx, $password))
[IO.File]::WriteAllText($file, "${password}:$store")
if (-not $NoClipboard) { Set-Clipboard -Value "${password}:$store" }
$hash = [Security.Cryptography.SHA256]::Create().ComputeHash($certificate.RawData)
"The key is on the clipboard and in $file"
'Fingerprint (public): ' + (-join ($hash | ForEach-Object { $_.ToString('x2') }))
