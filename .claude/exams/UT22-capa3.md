# Examen UT22, capa 3 (servicio y enganche con la emisión)

Responde con tus palabras. Claude corrige solo después de que respondas. Aprobado: 7/10 (2 puntos por pregunta).

1. Dos emisiones simultáneas del mismo autónomo: explica paso a paso por qué la segunda no puede leer el mismo «último registro» que la primera. ¿Qué pieza de PB-21 se reutiliza y qué pasa si alguien llama a `PrepararAltaAsync` fuera de ella?

2. ¿Por qué la factura y su registro se guardan en un único `SaveChanges` dentro de la transacción, en lugar de guardar primero la factura y después el registro? Describe el estado que podría quedar con la segunda opción.

3. Tras un fallo, `EmitirAsync` llama a `ChangeTracker.Clear()`. ¿Qué escenario evita? (Pista: hay una prueba que lo demuestra.)

4. Para comprobar que las pruebas de concurrencia no pasaban por casualidad, se quitó temporalmente el `FOR UPDATE`. ¿Qué demuestra que fallaran, y qué NO demuestra?

5. Factura de 100 € + 21 % de IVA con una retención del 15 %. ¿Qué `ImporteTotal` y qué `CuotaTotal` lleva el registro, y por qué no coinciden con lo que cobra el autónomo?
