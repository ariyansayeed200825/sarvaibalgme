@echo off
rem Creates YOUR release signing key (once). keytool asks for the passwords — they are never written into the project.
rem Keep island100-release.keystore and the passwords safe: Google Play updates need the same key forever.
if exist island100-release.keystore (echo island100-release.keystore already exists - not overwritten.& exit /b 1)
keytool -genkeypair -v -keystore island100-release.keystore -alias island100 -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Island Survival 100 Days, O=Island Survival team, C=BD"
if errorlevel 1 exit /b 1
echo.
echo Now copy keystore.properties.example to keystore.properties and type the two passwords there.
echo keystore.properties and the .keystore are in .gitignore - never put them in a public ZIP.
