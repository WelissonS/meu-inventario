# Meu Inventário — desenvolvimento 0.7.0-dev.1

Aplicativo pessoal de inventário doméstico: estoque, validades, consumo e reposição.

**Versão de desenvolvimento, não publicada.** A versão oficial permanece 0.6.14. Não substitua o aplicativo oficial por esta versão antes da aceitação integrada no navegador e autorização de publicação.

- Proteção da inicialização e das gravações locais; recuperação quando a confirmação falhar.
- Restauração JSON e ZIP com validação conservadora, cópia de proteção conferida e confirmação final. Chaves de pesquisa atuais não são alteradas. Conteúdo fotográfico incompatível exige revisão sem descarte do arquivo.
- Backups anteriores não são apagados automaticamente nesta versão. Confira o espaço livre local.
- Ajustes > Inventário na nuvem: acesso protegido aos serviços existentes de sincronização (diagnóstico), preparação local da migração e central financeira.
- Sincronização automática, migração real, IA integrada e gravações oficiais na nuvem ainda não liberadas. Sem contratação adicional; cobrança acumulada não verificável pela API disponível.

Validação: cinco cenários integrados simulados aprovados; aceitação da aplicação completa no navegador pendente. Consulte tests/sync-cross-device-audit-2026-12-11.md para evidências e limitações, incluindo concorrência com versões antigas.

Não publique dados pessoais, backups ou chaves neste repositório.
