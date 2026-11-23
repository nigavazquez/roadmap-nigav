# Llave para cifrar el permiso de Google de cada persona: el de Chat (capacidad
# `chat-source`) y el de Gmail (`gmail-source`). Gmail cifra con un contexto
# propio (`source: "gmail"`), así que un permiso no se descifra en la fila del
# otro. La descripción del recurso dice sólo Chat y se deja así: cambiarla es un
# apply que no aporta nada.
#
# Por qué KMS y no una clave en el `.env`: sería una credencial fija más, y
# quien leyera el `.env` descifraría todo. Con KMS la llave no sale nunca de
# AWS: la aplicación le pide a KMS que cifre y descifre con el rol de la
# instancia, y cada operación queda en CloudTrail.
#
# El contenedor llega al rol porque `metadata_options` deja el salto en 2
# (`main.tf`).

resource "aws_kms_key" "chat_tokens" {
  description             = "roadmap-it: permisos de Google Chat por persona"
  enable_key_rotation     = true
  deletion_window_in_days = 30
}

resource "aws_kms_alias" "chat_tokens" {
  name          = "alias/roadmap-chat-tokens"
  target_key_id = aws_kms_key.chat_tokens.key_id
}

data "aws_iam_policy_document" "chat_tokens" {
  statement {
    actions   = ["kms:Encrypt", "kms:Decrypt"]
    resources = [aws_kms_key.chat_tokens.arn]
  }
}

resource "aws_iam_role_policy" "chat_tokens" {
  name   = "roadmap-it-chat-tokens"
  role   = aws_iam_role.this.id
  policy = data.aws_iam_policy_document.chat_tokens.json
}

output "chat_tokens_key_id" {
  description = "Va en ROADMAP_CHAT_KMS_KEY_ID del .env de la instancia."
  value       = aws_kms_alias.chat_tokens.name
}
