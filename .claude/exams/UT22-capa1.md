# Examen UT22, capa 1 (dominio, huella y verificador)

Responde con tus palabras, sin mirar el código si puedes. Claude corrige solo después de que respondas. Aprobado: 7/10 (2 puntos por pregunta).

1. Si alguien cambia en la base de datos el `AnteriorId` del registro #3 para que apunte al #1, ¿por qué la huella del #3 sigue cuadrando y qué comprobación del verificador lo detecta?

2. La huella del registro de alta incluye la huella del registro anterior. Explica qué ganamos con eso frente a hashear solo los datos de la factura, y qué se puede detectar gracias a ello que de otro modo no.

3. ¿Por qué el huso horario de Europe/Madrid está calculado con una regla escrita en el código en lugar de usar `TimeZoneInfo`? Di un riesgo concreto de cada opción.

4. Dos pruebas usan vectores calculados con Python y una usa el ejemplo oficial de la AEAT. ¿Qué error del código se escaparía si los valores esperados se calcularan llamando a `HuellaVerifactu.Calcular` dentro de la propia prueba?

5. ¿Por qué `HuellaVerifactu` rechaza un importe con 3 decimales en lugar de redondearlo? Pon un ejemplo de lo que podría salir mal si redondeara.
