# QuincenaYa

[![CI](https://github.com/KelpieAP/quincenaya/actions/workflows/ci.yml/badge.svg)](https://github.com/KelpieAP/quincenaya/actions/workflows/ci.yml)

Libreta digital de fiado y abonos en quincena con **CoDi® Push y QR** vía **pey** a **$0.00 de comisión** para negocios de barrio en México.

- **Demo en vivo:** https://quincenaya.onrender.com
- **Video Demo (YouTube):** https://youtu.be/yDz8IQB0sEc

<!-- HACKATON-CRITERIA-START -->
## Guía rápida para el Jurado (5 Criterios Oficiales · Hackatón México 2026)

> Cada fila enlaza al segundo exacto del video demo (`0:46`) y al archivo de código en este repositorio:

| Criterio Oficial (Peso) | Segundo en Video | Qué demuestra | Evidencia en Código |
| :--- | :---: | :--- | :--- |
| **1. Uso de CoDi® y API de `pey` (30%)** | [`0:08` Generación QR](https://youtu.be/yDz8IQB0sEc?t=8) · [`0:17` Escaneo real](https://youtu.be/yDz8IQB0sEc?t=17) | Generación de QR CoDi® real en producción + escaneo en app bancaria | [server/peyClient.ts](server/peyClient.ts) |
| **2. Impacto y relevancia (25%)** | [`0:00` Problema](https://youtu.be/yDz8IQB0sEc?t=0) · [`0:24` Ahorro 4.06%](https://youtu.be/yDz8IQB0sEc?t=24) | Tienditas y comercios de barrio digitalizan su libreta de fiado sin pagar comisiones | [README.md](README.md) |
| **3. Experiencia y diseño (15%)** | [`0:08` Flujo UX](https://youtu.be/yDz8IQB0sEc?t=8) | Abono 50% o liquidación total en 1 clic, recordatorio por WhatsApp y recibo imprimible | [src/App.tsx](src/App.tsx) |
| **4. Ejecución técnica (15%)** | [`0:24` Webhook e Idempotencia](https://youtu.be/yDz8IQB0sEc?t=24) | Cálculo de saldo pendiente en SQLite, webhook HMAC-SHA256 e historial de abonos en vivo | [server/index.ts](server/index.ts) · [server/db.ts](server/db.ts) |
| **5. Originalidad (15%)** | [`0:00` Propuesta](https://youtu.be/yDz8IQB0sEc?t=0) · [`0:32` Ventajas](https://youtu.be/yDz8IQB0sEc?t=32) | Digitaliza el fiado tradicional de México uniendo WhatsApp + QR/Push CoDi® sin tarjetas | [src/App.tsx](src/App.tsx) |

## Ventajas clave frente a otras propuestas

- **Demo web en 1 clic (sin descargas ni APKs):** funciona directo en cualquier navegador móvil o de escritorio sin instalar apps.
- **Código 100% abierto y auditable:** frontend + backend completos en GitHub con validación de tipos y build en producción.
- **Uso multi-endpoint real de `pey`:** `POST /codi/qr` + `POST /codi/pn` (Push) + Standard Webhooks HMAC-SHA256.
- **Cobros reales a `$0.01 MXN`:** modo jurado activo en producción para validar con cualquier app bancaria de México.
<!-- HACKATON-CRITERIA-END -->

> **Por qué nace:** En millones de carnicerías, papelerías y estéticas de México se anota en libreta de papel hasta la quincena. QuincenaYa digitaliza esa libreta, permite cobrar saldo total o abonos del 50% en 1 clic vía CoDi® y actualiza cada cuenta automáticamente.

---

## Qué hace

- **Libreta digital por cliente:** lleva el historial detallado de consumos anotados y abonos aplicados en tiempo real.
- **Pago completo o Abono del 50%:** el comercio o el cliente (`?negocio=...&cliente=...&vista=cliente`) elige liquidar el saldo total o abonar la mitad vía **CoDi Push (`POST /codi/pn`)** o **QR (`POST /codi/qr`)**.
- **Cobranza masiva de quincena:** envía en 1 clic solicitudes Push CoDi a todos los clientes con saldo pendiente.
- **Conciliación automática + Comprobante en ceros:** al acreditarse el pago por webhook, el saldo baja automáticamente y entrega un comprobante digital con QR.
- **Modo Demo `$0.01 MXN` + vista rápida opcional:** permite probar abonos reales por 1 centavo o simular la confirmación desde el navegador.

---

## Seguridad e idempotencia

- **Verificación criptográfica de webhooks:** `POST /api/webhooks/pey` valida la firma HMAC de **Standard Webhooks** (`standardwebhooks`) sobre el `rawBody` exacto.
- **Idempotencia atómica en SQLite:** cada abono queda registrado en `processed_webhooks`, bloqueando duplicados para jamás descontar dos veces la misma transacción.
- **Privacidad de clientes:** no se almacenan CLABEs bancarias ni contraseñas; las llaves de API viven únicamente en variables de entorno del servidor.
- **Sandbox bloqueado en producción:** `/api/customers/:id/sandbox-confirm` responde `403 Forbidden` cuando existe una API key real.

---

## Cómo está hecho

```mermaid
flowchart LR
    Tendero["📒 Libreta QuincenaYa"] -->|"Anota fiado / Cobra quincena"| API["⚙️ Express + Node 24"]
    Cliente["📱 Portal del Cliente"] <-->|"SSE saldo + Abono CoDi"| API
    API <-->|"Saldos + processed_webhooks"| DB[("🗄️ SQLite")]
    API -->|"POST /codi/pn o /codi/qr"| Pey["💳 API de pey"]
    Pey -->|"Cobra abono (0% comisión)"| Banxico["🏦 Red CoDi® Banxico"]
    Pey -->|"Webhook firmado (HMAC)"| Webhook["🔐 POST /api/webhooks/pey"]
    Webhook --> DB
    Webhook -->|"customer_paid -> Descuenta saldo"| Tendero
    Webhook -->|"customer_paid -> Recibo QR"| Cliente
```

---

## Un cobro, paso a paso

```mermaid
sequenceDiagram
    actor T as Negocio (Don Pepe)
    participant Q as QuincenaYa Server
    participant P as API de pey / CoDi®
    actor C as Cliente frecuente

    T->>Q: Elige cliente, selecciona "Abono 50%" o "Liquidar" ($0.01 demo)
    Q->>P: POST /codi/pn o POST /codi/qr (metadata customerId)
    P-->>Q: Devuelve transactionId / qrString
    C->>P: Aprueba el pago en su app bancaria
    P->>Q: POST /api/webhooks/pey (Standard Webhooks)
    Q->>Q: Valida HMAC + registra abono + recalcula saldo
    Q-->>T: SSE customer_paid -> Saldo actualizado al instante
    Q-->>C: SSE customer_paid -> Comprobante de saldo al día
```

---

## Lo que sigue (Roadmap)

**Hoy en vivo:** libreta digital con consumos, abonos parciales (50%) o totales por CoDi®, cobranza masiva en quincena e idempotencia.

1. **Recordatorios automáticos días 15 y último:** envío programado de Push con resumen de consumos.
2. **Límite de crédito inteligente:** topes configurables por cliente frecuente.
3. **Monedero de cliente puntual:** recompensas por liquidar a tiempo vía CoDi®.

---

## Documentación de pey

- Documentación oficial: https://docs.pey.mx
- Portal de comercio y webhooks: https://portal.pey.mx
- Portal del Hackatón México 2026: https://pey.build

---

## Textos listos para postular y entregar en `pey.build`

### Descripción del Proyecto (máx. 500 palabras)
**QuincenaYa** digitaliza la libreta de fiado y abonos de negocios de barrio en México conectando cada cuenta de cliente con cobros **CoDi® Push y QR** mediante el API de pey a **$0 comisiones**.

### Instrucciones para probar el Proyecto (máx. 1000 palabras)
1. Abre **QuincenaYa** con **Demo $0.01 MXN** encendido.
2. Elige cualquier cliente con saldo en la libreta, selecciona **Liquidar todo** o **Abono 50%**, y cobra por **QR**, **Push** (agregando tu celular en `+ Nuevo cliente`) o **Simular abono (vista rápida)**.
3. También puedes anotar un nuevo consumo con **+ Anotar fiado** y probar el botón **Idempotencia**.

### Declaración de componentes previos y de terceros (Sección 9)
Construido durante el Hackatón México 2026 usando librerías open-source estándar (`react`, `express`, `tailwindcss`, `lucide-react`, `qrcode`, `standardwebhooks`, `node:sqlite`).

---

## Autoría

Proyecto desarrollado para el **Hackatón México 2026** — creado por **Kelpie Alcalá**.
