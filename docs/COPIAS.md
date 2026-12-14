# Copias de seguridad del CRM

## Que se copia y donde

- **Cada noche a las 03:15 (hora de Espana)** el workflow `.github/workflows/copia-seguridad.yml`
  vuelca la base de Supabase entera (tablas del CRM y usuarios de Auth) con `pg_dump`.
- La copia sale **cifrada con age**. Sin la llave privada no se puede abrir, aunque alguien
  consiga el archivo.
- Se guarda en tres sitios:
  1. GitHub, Actions > "Copia de seguridad" > Artifacts: 30 dias (la del dia 1 de cada mes, 90).
  2. Rama `copias` de este repo: las 7 ultimas.
  3. Google Drive de mariona@socialseogrowth.com (GoodWood MJ > 07 Copias de seguridad > CRM Settervia), que
     sube una tarea programada de Claude cada manana. Ahi se guardan 30 diarias y una por mes.

## La llave

- Llave publica (cifra, puede estar en el repo):
  `age1dzsmmv4nfspjn87rdeqyeand60dnwy76z83klxg40lsnd20lnsjsjwyrj9`
- Llave privada (descifra): archivo `Llave copias CRM Settervia.txt`. **No esta en el repo.**
  La guarda Mariona en su gestor de contrasenas y en un sitio fuera de GitHub y de Drive.
  Si se pierde, las copias no se pueden abrir: se genera otra (`age-keygen`) y se cambia la
  publica en el workflow.

## Secreto necesario

`BACKUP_DATABASE_URL` en Settings > Secrets and variables > Actions. Es la conexion del rol
`copias` (solo lectura: `pg_read_all_data` + `bypassrls`), creado el 14 dic 2026 desde el SQL
editor con contrasena generada por Postgres (nadie la ha escrito). Para cambiarla se vuelve a
ejecutar ese mismo SQL (alter role copias ... password) y se actualiza el secreto.
Primera copia correcta: 14 dic 2026 (486 KB cifrada).

## Como restaurar

```bash
age -d -i "Llave copias CRM Settervia.txt" -o base.dump crm-settervia-AAAA-MM-DD.dump.age
pg_restore --list base.dump | head          # comprobar que esta entera
pg_restore --no-owner --no-privileges --clean --if-exists -d "<URL de la base de destino>" base.dump
```

Restaurar primero en un proyecto de prueba de Supabase, nunca encima de produccion sin
haberlo probado. Prueba de restauracion: una vez al mes.
