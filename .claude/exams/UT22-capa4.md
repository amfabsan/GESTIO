# Examen UT22, capa 4 (API)

Responde con tus palabras. Claude corrige solo después de que respondas. Aprobado: 7/10 (2 puntos por pregunta).

1. La verificación de la cadena es un `GET`, no un `POST`. ¿Por qué es correcto aunque «haga trabajo» (recalcular huellas)?

2. La prueba de rutas recorre TODOS los controladores, no solo `RegistrosFacturacionController`. ¿Qué cambio futuro detecta gracias a eso, y qué tipo de modificación de registros seguiría sin detectar?

3. Si un usuario no autenticado llama a la API, ¿qué código HTTP recibe? ¿Y un autónomo que consulta los registros de otro? ¿Por qué no son el mismo?

4. ¿Por qué no hay una prueba HTTP de extremo a extremo (con `WebApplicationFactory`) en esta capa, y qué riesgo concreto deja eso sin cubrir?
