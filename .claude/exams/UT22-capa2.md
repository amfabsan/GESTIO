# Examen UT22, capa 2 (persistencia)

Responde con tus palabras. Claude corrige solo después de que respondas. Aprobado: 7/10 (2 puntos por pregunta).

1. La inmutabilidad está en dos sitios: la guarda en `SaveChanges` y el trigger de PostgreSQL. Di un caso concreto que solo para el trigger y otro que solo para la guarda.

2. Se quitó el índice único «un inicio de cadena por autónomo». ¿Por qué seguimos sin poder tener dos inicios de cadena del mismo autónomo? Nombra las dos piezas que lo impiden.

3. ¿Qué índice impide que la cadena se divida en dos ramas? Describe la fila que lo violaría.

4. Las pruebas de PostgreSQL crean un esquema temporal. ¿Qué pasaría con tus datos de desarrollo si no lo hicieran, y por qué la prueba de inmutabilidad no podría ni siquiera limpiar lo que crea?

5. Si mañana tuvieras que corregir un registro mal generado en producción, ¿qué te obliga a hacer este diseño y por qué eso es justo lo que quiere la normativa?
