# Meu Inventário 0.8 — APK experimental

Base: HTML oficial 0.7.5. Esta pasta não modifica a versão publicada. O pacote **br.com.meuinventario.dev** é exclusivamente de teste, com armazenamento isolado e importação real bloqueada. Use apenas dados fictícios. O APK de depuração usa assinatura temporária; não é a distribuição definitiva nem se destina a atualizações permanentes. Nenhum login Google, Drive ou SQLite nativo foi ativado ainda.

## Compilar
Node 22+, JDK 21, Android SDK 36, Capacitor 8.0.0 fixado inicialmente (reavaliar atualização/segurança antes da distribuição). Na pasta mobile: npm install; npm run android; cd android; ./gradlew assembleDebug. O HTML é copiado para www e tem os service workers removidos somente na cópia nativa. O armazenamento nesta etapa ainda é o armazenamento web local da WebView, não SQLite. A aplicação pode apresentar limitações em recursos nativos ainda não integrados (câmera, arquivos, voz, exportação e links). O build não implica teste em aparelho.

## Próxima integração
Google Credential Manager para identidade e AuthorizationClient para drive.file. Criar credenciais Android e Web no mesmo projeto Google, vinculadas ao identificador e SHA-1 da assinatura correspondente. Não usar WebView para tela de OAuth e não armazenar tokens em localStorage. Drive REST por adaptador nativo, isolamento por conta, IDs estáveis e reconciliação; SQLite transacional e fila offline. Cloudflare permanece responsável pelas APIs de IA e seus limitadores; requer nova autenticação compatível com APK, independente da permissão Drive. Nenhum segredo no código. Não vincular a conta, criar pastas reais, migrar ou publicar sem autorização.

Referências: https://capacitorjs.com/docs/v8/android ; https://developers.google.com/identity/authorization/overview ; https://developers.google.com/workspace/drive/api/guides/api-specific-auth .
