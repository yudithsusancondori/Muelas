@echo off
setlocal
rem Crea la base "muelitas" y carga muelitas.sql. No borra ni reemplaza nada.
cd /d "%~dp0"
set "BASE=muelitas"
if not "%~1"=="" set "BASE=%~1"
set "PGPASSWORD=123456"
set "PGCLIENTENCODING=UTF8"
set "BIN="
for /d %%D in ("C:\Program Files\PostgreSQL\*") do if exist "%%~D\bin\psql.exe" set "BIN=%%~D\bin"
if not defined BIN goto sinpg
echo Usando PostgreSQL de: %BIN%
"%BIN%\createdb.exe" -h localhost -U postgres -E UTF8 -T template0 %BASE%
if errorlevel 1 goto nocrea
"%BIN%\psql.exe" -h localhost -U postgres -d %BASE% -q -1 -v ON_ERROR_STOP=1 -o NUL -f muelitas.sql
if errorlevel 1 goto nocarga
"%BIN%\psql.exe" -h localhost -U postgres -d %BASE% -c "SELECT (SELECT count(*) FROM usuarios) AS usuarios, (SELECT count(*) FROM citas) AS citas, (SELECT count(*) FROM servicios) AS tratamientos"
echo LISTO: la base "%BASE%" quedo cargada.
goto fin
:sinpg
echo ERROR: no se encontro PostgreSQL en C:\Program Files\PostgreSQL
goto fin
:nocrea
echo ERROR: no se pudo crear la base. Puede que ya exista, que la clave no sea 123456
echo o que PostgreSQL este apagado. Mira la seccion PROBLEMAS del archivo de instrucciones.
goto fin
:nocarga
echo ERROR: la base se creo pero no se cargaron los datos. Mira el mensaje de arriba.
:fin
pause
