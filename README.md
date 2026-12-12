# Meu Inventário — 0.7.0-dev.10

Aplicativo pessoal de inventário doméstico: estoque, validades, consumo e reposição.

**Candidato de desenvolvimento.** A versão oficial do PWA continua 0.6.14. A página privada do assistente está publicada no Worker (0.7-infra.149), sem substituir o PWA. A publicação do PWA depende de autorização e aceitação no navegador.

- Mesma chave principal local `meu-inventario-v01`; preserva o endereço do aplicativo, manifesto e arquivos de ícones.
- Proteção de inicialização e gravação, recuperação e restauração JSON/ZIP com cópia conferida. Não elimina backups anteriores automaticamente. Abas antigas ainda podem concorrer com a versão nova.
- Aba Assistente: consulta local, histórico opcional, preparação de contexto, entrada para IA protegida, fotografia e pesquisa online. No PWA, o OpenRouter abre em outra página autenticada; não é uma chamada direta ao provedor. Rascunho transferido com confirmação e opção de copiar se o navegador bloquear.
- Worker 0.7-infra.149: conversa real OpenRouter gratuita já confirmada, histórico local, leitura de rótulos e pesquisa Tavily por nome/variante. As últimas funções publicadas ainda precisam de confirmação no navegador. Gemini permanece bloqueado. Nenhuma geração automática, nenhum modelo pago autorizado.
- Inventário na nuvem: diagnóstico de sincronização, preparação de migração e central financeira. Migração real e gravações oficiais na nuvem ainda bloqueadas.

A cobrança acumulada não foi verificada independentemente. Não publique dados pessoais, backups ou chaves. Evidências e limitações: tests/sync-cross-device-audit-2026-12-11.md.
