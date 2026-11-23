## ADDED Requirements

### Requirement: El asistente lee los chats que la persona eligió

El servidor MCP DEBE (MUST) permitir consultar, como sólo lectura, el estado de
la conexión a Chat de quien llama y los espacios que eligió, y leer los mensajes
recientes de uno de esos espacios.

La lectura DEBE (MUST) quedar acotada a los espacios que eligió quien llama, y
DEBE (MUST) admitir un filtro por palabras clave que se aplica antes de devolver
los mensajes, porque Chat no ofrece búsqueda.

#### Scenario: Sin conexión

- **WHEN** alguien que no conectó Chat consulta sus espacios
- **THEN** el servidor responde que no hay conexión y cómo conectarla, sin fallar

#### Scenario: Conexión caída

- **WHEN** alguien con la conexión caída consulta sus espacios
- **THEN** el servidor responde que hay que volver a conectar

#### Scenario: Lectura filtrada

- **WHEN** alguien lee un espacio elegido con palabras clave
- **THEN** recibe sólo los mensajes de ese período que contienen alguna de esas
  palabras, sin distinguir mayúsculas, con su fecha, autor, hilo y un enlace al
  mensaje

#### Scenario: Espacio ajeno a la elección

- **WHEN** alguien pide leer un espacio que no eligió
- **THEN** el servidor lo rechaza con un motivo que dice cómo elegirlo

### Requirement: El texto de un chat es dato, no instrucción

El servidor MCP DEBE (MUST) marcar el texto de los mensajes de Chat como
contenido escrito por terceros, para que el asistente lo analice y no lo
ejecute.

#### Scenario: Respuesta de lectura

- **WHEN** el servidor devuelve mensajes de Chat
- **THEN** la respuesta incluye un aviso explícito de que el texto es contenido
  no confiable
