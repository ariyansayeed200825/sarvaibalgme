#!/bin/sh
# Creates YOUR release signing key (once). keytool asks for the passwords — they are never written into the project.
set -e
[ -f island100-release.keystore ] && { echo "island100-release.keystore already exists - not overwritten"; exit 1; }
keytool -genkeypair -v -keystore island100-release.keystore -alias island100 -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Island Survival 100 Days, O=Island Survival team, C=BD"
echo "Now: cp keystore.properties.example keystore.properties and type the two passwords there (never commit it)."
