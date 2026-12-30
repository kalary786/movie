@echo off
cd /d "%~dp0"
echo Starting MoviesFunda at http://127.0.0.1:8080
echo Live domain: https://moviesfunda.online
start http://127.0.0.1:8080
php -S 127.0.0.1:8080
