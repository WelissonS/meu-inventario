# Teste privado do assistente Android — 0.8.104

Autorização do proprietário em 16/12/2026: preparar teste privado sem publicação oficial.

- Base 8d8613a (descendente direto da versão distribuída 0.8.103 / 66c9759, 26 commits à frente, sem divergência). Diff de armazenamento/sincronização não alterou código de persistência; preservados pacote br.com.meuinventario.dev, origem HTTPS localhost e armazenamento existente. Mudanças de interface/Drive/assistente incluídas. Testes sintéticos não substituem backup e teste físico.
- Código-fonte mantém gate false; somente a cópia gerada na branch exclusiva e com env explícito recebe gate true. Versão reservada 0.8.104 (1104). Futuras versões distribuídas precisam ter versionCode superior ao instalado; não reutilizar 1104.
- Workflow compila, verifica protocolos, Chromium, JUnit e assinatura estável existente, falha se certificado/pacote/versão divergirem. Usa segredos existentes somente no runner. Armazena APK e hash em rascunho do repositório privado de distribuição; não publica release, não inclui manifesto, não modifica latest 0.8.103, não disponibiliza artefato no repositório público.
- Antes de instalar: confirmar resultado CI, rascunho privado e hash, backup verificável, instalar como atualização sem desinstalar ou limpar dados. Se não aceitar atualização, parar.
- Assistente requer sessão owner válida e consentimento nativo, quota verificada, preço zero e sem fallback pago. Nenhuma conversa real iniciada pela compilação.
