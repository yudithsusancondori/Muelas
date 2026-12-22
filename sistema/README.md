# Muelitas

Página web y sistema de citas para un consultorio dental. Node.js + Express, PostgreSQL y frontend sin compilación.

## Encender

Doble clic en `iniciar.bat`, o:

```
npm install
npm start
```

Abre http://localhost:3100. La primera vez se crean solas la base `muelitas`, las tablas y los datos de ejemplo.
Los datos de conexión están en `.env` (usa `.env.example` como modelo).

## Cuentas de ejemplo

La contraseña de todas es el valor de `CLAVE_INICIAL` en `.env`.

| Tipo | Correo |
| --- | --- |
| Administrador | admin@muelitas.test |
| Secretaria | secretaria@muelitas.test |
| Doctor | doctor@muelitas.test, doctor2@muelitas.test, doctor3@muelitas.test |
| Paciente | paciente@muelitas.test |

## Qué puede hacer cada uno

- **Paciente:** se registra, reserva en horarios libres, cancela, ve su historial e indicaciones.
- **Doctor:** ve sus citas, escribe notas, lleva la ficha y el odontograma, recibe recordatorios en su panel.
- **Secretaria:** agenda por doctor (arrastrar para mover), confirma, reprograma, registra pacientes, programa recordatorios y bloquea días.
- **Administrador:** todo lo de recepción, más usuarios, horarios, tratamientos, precios y textos de la web.

Las notas clínicas y el odontograma solo los ven los doctores que atienden al paciente.

## Pruebas

`npm test` usa una base temporal `muelitas_test`, que crea y borra; no toca la real.

## Antes de publicarla en internet

1. Cambia la contraseña de las cuentas de ejemplo y la de PostgreSQL.
2. Reemplaza doctores, precios, teléfono y dirección de ejemplo por los reales (panel del administrador).
3. Usa https y pon `COOKIE_SEGURA=1`.
4. Programa copias de seguridad con `pg_dump`.
