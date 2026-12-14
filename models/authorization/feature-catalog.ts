// Descriptive metadata only. Authorization remains enforced by the models and endpoints.
export interface FeatureDefinition {
  readonly name: string;
  readonly description: string;
  readonly module: string;
  readonly kind: "permission" | "technical" | "system";
}

export const featureCatalog = {
  "read:invitation_token": {
    name: "Consultar convite validado",
    description:
      "Controle interno de saída após validar um convite. Não é atribuível a papéis nem dispensa a verificação do token.",
    module: "Usuários",
    kind: "system",
  },
  "accept:invitation_token": {
    name: "Consultar resultado da aceitação de convite",
    description:
      "Controle interno de saída após consumir um convite válido. Não é atribuível a papéis nem autoriza criar contas sem convite.",
    module: "Usuários",
    kind: "system",
  },
  "assign:roles": {
    name: "Atribuir papéis e ajustar permissões individuais",
    description:
      "Permite atribuir um papel e retirar ou restaurar features herdadas, com justificativa. Respeita os limites de delegação, as contas protegidas e as restrições do usuário.",
    module: "Papéis e permissões",
    kind: "permission",
  },
  "read:roles": {
    name: "Consultar papéis e permissões",
    description:
      "Permite consultar os papéis e o catálogo de features. Não permite criar, editar ou atribuir papéis a usuários.",
    module: "Papéis e permissões",
    kind: "permission",
  },
  "create:roles": {
    name: "Cadastrar papéis",
    description:
      "Permite criar papéis personalizados com features que o responsável pode delegar. Não permite criar papéis protegidos nem atribuí-los a usuários.",
    module: "Papéis e permissões",
    kind: "permission",
  },
  "update:roles": {
    name: "Editar papéis",
    description:
      "Permite editar papéis dentro dos limites de delegação do responsável. Papéis do sistema e permissões técnicas exigem também dev. Não permite atribuir papéis a usuários.",
    module: "Papéis e permissões",
    kind: "permission",
  },
  dev: {
    name: "Desenvolvedor",
    description:
      "Autoriza operações que verificam explicitamente a feature dev, incluindo a edição direta de features. Não concede automaticamente todas as demais permissões.",
    module: "Sistema",
    kind: "technical",
  },
  banned: {
    name: "Usuário banido",
    description:
      "Bloqueia a autorização e o acesso autenticado, mesmo que a conta possua outras features. É controlada pelas operações de banimento; não é uma permissão de papel.",
    module: "Usuários",
    kind: "system",
  },
  "ban:user": {
    name: "Banir usuários",
    description:
      "Permite banir outra conta, registrar justificativa e encerrar suas sessões. Não permite banir a própria conta ou desenvolvedores, nem desfazer banimentos.",
    module: "Usuários",
    kind: "permission",
  },
  "unban:user": {
    name: "Desfazer banimentos",
    description:
      "Permite remover o banimento com justificativa. Preserva as demais condições de acesso e exige novo login da conta afetada.",
    module: "Usuários",
    kind: "permission",
  },
  "create:user": {
    name: "Cadastrar usuários",
    description:
      "Permite gerenciar convites de cadastro em conjunto com assign:roles. O convidado define sua própria senha e recebe apenas o papel autorizado.",
    module: "Usuários",
    kind: "permission",
  },
  "read:user": {
    name: "Consultar usuário",
    description:
      "Permite consultar o próprio cadastro. Consultar outros usuários exige também read:user:others. Não permite editar cadastros.",
    module: "Usuários",
    kind: "permission",
  },
  "read:user:others": {
    name: "Consultar outros usuários",
    description:
      "Amplia read:user para consultar e listar outras contas. Exige também read:user; não permite editar ou banir usuários.",
    module: "Usuários",
    kind: "permission",
  },
  "update:user": {
    name: "Editar usuário",
    description:
      "Permite atualizar o próprio cadastro nos campos autorizados. Editar outras contas exige também update:user:others. Não concede edição de features.",
    module: "Usuários",
    kind: "permission",
  },
  "update:user:others": {
    name: "Editar outros usuários",
    description:
      "Amplia update:user para atualizar outras contas. Exige também update:user; a edição direta de features exige adicionalmente dev.",
    module: "Usuários",
    kind: "permission",
  },
  "read:user:self": {
    name: "Dados da própria sessão",
    description:
      "Identifica o filtro de saída dos dados do usuário autenticado. A consulta atual é autorizada por read:session; esta feature não concede acesso adicional isoladamente.",
    module: "Sessões",
    kind: "system",
  },
  "read:activation_token": {
    name: "Ativar cadastro",
    description:
      "Participa do fluxo de ativação por token válido. É atribuída à conta pendente e substituída na ativação; não deve integrar papéis de contas ativas.",
    module: "Ativação",
    kind: "system",
  },
  "create:session": {
    name: "Iniciar sessão",
    description:
      "Permite iniciar uma sessão com credenciais válidas. Não contorna banimentos nem concede acesso aos módulos.",
    module: "Sessões",
    kind: "permission",
  },
  "read:session": {
    name: "Consultar sessão",
    description:
      "Permite consultar os dados da própria conta a partir de uma sessão válida. Não permite consultar sessões de outros usuários.",
    module: "Sessões",
    kind: "permission",
  },
  "read:status:all": {
    name: "Consultar infraestrutura",
    description:
      "Permite consultar detalhes restritos da saúde da infraestrutura, além do status público. Não permite alterar serviços.",
    module: "Infraestrutura",
    kind: "technical",
  },
  "read:migrations": {
    name: "Consultar migrations",
    description:
      "Permite consultar migrations pendentes do banco de dados. Não permite executá-las.",
    module: "Infraestrutura",
    kind: "technical",
  },
  "create:migrations": {
    name: "Executar migrations",
    description:
      "Permite executar migrations pendentes e alterar a estrutura do banco de dados. É uma permissão técnica de manutenção.",
    module: "Infraestrutura",
    kind: "technical",
  },
  "create:collections": {
    name: "Cadastrar coleções",
    description:
      "Permite cadastrar coleções, respeitando as validações e os vínculos exigidos pelo módulo. Não concede edição ou exclusão de registros existentes.",
    module: "Coleções",
    kind: "permission",
  },
  "read:collections": {
    name: "Consultar coleções",
    description:
      "Permite consultar coleções conforme as regras de acesso do módulo. Não permite cadastrar, editar ou excluir registros.",
    module: "Coleções",
    kind: "permission",
  },
  "update:collections": {
    name: "Editar coleções",
    description:
      "Permite editar coleções nos campos e estados autorizados pelo módulo. Não contorna validações nem concede operações com features próprias.",
    module: "Coleções",
    kind: "permission",
  },
  "remove:collections": {
    name: "Excluir coleções",
    description:
      "Permite excluir coleções, respeitando vínculos, estados e regras de integridade. Não autoriza excluir registros de outros módulos.",
    module: "Coleções",
    kind: "permission",
  },
  "create:categories": {
    name: "Cadastrar categorias",
    description:
      "Permite cadastrar categorias, respeitando as validações e os vínculos exigidos pelo módulo. Não concede edição ou exclusão de registros existentes.",
    module: "Categorias",
    kind: "permission",
  },
  "read:categories": {
    name: "Consultar categorias",
    description:
      "Permite consultar categorias conforme as regras de acesso do módulo. Não permite cadastrar, editar ou excluir registros.",
    module: "Categorias",
    kind: "permission",
  },
  "read:categories:public": {
    name: "Consultar categorias públicos",
    description:
      "Permite consultar categorias disponibilizados para acesso público, respeitando os filtros de publicação e acesso. Não concede acesso interno nem operações de alteração.",
    module: "Categorias",
    kind: "permission",
  },
  "update:categories": {
    name: "Editar categorias",
    description:
      "Permite editar categorias nos campos e estados autorizados pelo módulo. Não contorna validações nem concede operações com features próprias.",
    module: "Categorias",
    kind: "permission",
  },
  "remove:categories": {
    name: "Excluir categorias",
    description:
      "Permite excluir categorias, respeitando vínculos, estados e regras de integridade. Não autoriza excluir registros de outros módulos.",
    module: "Categorias",
    kind: "permission",
  },
  "create:locations": {
    name: "Cadastrar localizações",
    description:
      "Permite cadastrar localizações, respeitando as validações e os vínculos exigidos pelo módulo. Não concede edição ou exclusão de registros existentes.",
    module: "Localizações",
    kind: "permission",
  },
  "read:locations": {
    name: "Consultar localizações",
    description:
      "Permite consultar localizações conforme as regras de acesso do módulo. Não permite cadastrar, editar ou excluir registros.",
    module: "Localizações",
    kind: "permission",
  },
  "update:locations": {
    name: "Editar localizações",
    description:
      "Permite editar localizações nos campos e estados autorizados pelo módulo. Não contorna validações nem concede operações com features próprias.",
    module: "Localizações",
    kind: "permission",
  },
  "delete:locations": {
    name: "Excluir localizações",
    description:
      "Permite excluir localizações, respeitando vínculos, estados e regras de integridade. Não autoriza excluir registros de outros módulos.",
    module: "Localizações",
    kind: "permission",
  },
  "create:agents": {
    name: "Cadastrar agentes",
    description:
      "Permite cadastrar agentes, respeitando as validações e os vínculos exigidos pelo módulo. Não concede edição ou exclusão de registros existentes.",
    module: "Agentes",
    kind: "permission",
  },
  "read:agents": {
    name: "Consultar agentes",
    description:
      "Permite consultar agentes conforme as regras de acesso do módulo. Não permite cadastrar, editar ou excluir registros.",
    module: "Agentes",
    kind: "permission",
  },
  "read:agents:public": {
    name: "Consultar agentes públicos",
    description:
      "Permite consultar agentes disponibilizados para acesso público, respeitando os filtros de publicação e acesso. Não concede acesso interno nem operações de alteração.",
    module: "Agentes",
    kind: "permission",
  },
  "update:agents": {
    name: "Editar agentes",
    description:
      "Permite editar agentes nos campos e estados autorizados pelo módulo. Não contorna validações nem concede operações com features próprias.",
    module: "Agentes",
    kind: "permission",
  },
  "delete:agents": {
    name: "Excluir agentes",
    description:
      "Permite excluir agentes, respeitando vínculos, estados e regras de integridade. Não autoriza excluir registros de outros módulos.",
    module: "Agentes",
    kind: "permission",
  },
  "create:materials": {
    name: "Cadastrar materiais",
    description:
      "Permite cadastrar materiais, respeitando as validações e os vínculos exigidos pelo módulo. Não concede edição ou exclusão de registros existentes.",
    module: "Materiais",
    kind: "permission",
  },
  "read:materials": {
    name: "Consultar materiais",
    description:
      "Permite consultar materiais conforme as regras de acesso do módulo. Não permite cadastrar, editar ou excluir registros.",
    module: "Materiais",
    kind: "permission",
  },
  "read:materials:public": {
    name: "Consultar materiais públicos",
    description:
      "Permite consultar materiais disponibilizados para acesso público, respeitando os filtros de publicação e acesso. Não concede acesso interno nem operações de alteração.",
    module: "Materiais",
    kind: "permission",
  },
  "update:materials": {
    name: "Editar materiais",
    description:
      "Permite editar materiais nos campos e estados autorizados pelo módulo. Não contorna validações nem concede operações com features próprias.",
    module: "Materiais",
    kind: "permission",
  },
  "delete:materials": {
    name: "Excluir materiais",
    description:
      "Permite excluir materiais, respeitando vínculos, estados e regras de integridade. Não autoriza excluir registros de outros módulos.",
    module: "Materiais",
    kind: "permission",
  },
  "create:media": {
    name: "Cadastrar mídias",
    description:
      "Permite cadastrar mídias, respeitando as validações e os vínculos exigidos pelo módulo. Não concede edição ou exclusão de registros existentes.",
    module: "Mídias",
    kind: "permission",
  },
  "read:media": {
    name: "Consultar mídias",
    description:
      "Permite consultar mídias conforme as regras de acesso do módulo. Não permite cadastrar, editar ou excluir registros.",
    module: "Mídias",
    kind: "permission",
  },
  "read:media:public": {
    name: "Consultar mídias públicos",
    description:
      "Permite consultar mídias disponibilizados para acesso público, respeitando os filtros de publicação e acesso. Não concede acesso interno nem operações de alteração.",
    module: "Mídias",
    kind: "permission",
  },
  "update:media": {
    name: "Editar mídias",
    description:
      "Permite editar mídias nos campos e estados autorizados pelo módulo. Não contorna validações nem concede operações com features próprias.",
    module: "Mídias",
    kind: "permission",
  },
  "delete:media": {
    name: "Excluir mídias",
    description:
      "Permite excluir mídias, respeitando vínculos, estados e regras de integridade. Não autoriza excluir registros de outros módulos.",
    module: "Mídias",
    kind: "permission",
  },
  "create:documents": {
    name: "Cadastrar documentos",
    description:
      "Permite cadastrar documentos, respeitando as validações e os vínculos exigidos pelo módulo. Não concede edição ou exclusão de registros existentes.",
    module: "Documentos",
    kind: "permission",
  },
  "read:documents": {
    name: "Consultar documentos",
    description:
      "Permite consultar documentos conforme as regras de acesso do módulo. Não permite cadastrar, editar ou excluir registros.",
    module: "Documentos",
    kind: "permission",
  },
  "read:documents:public": {
    name: "Consultar documentos públicos",
    description:
      "Permite consultar documentos disponibilizados para acesso público, respeitando os filtros de publicação e acesso. Não concede acesso interno nem operações de alteração.",
    module: "Documentos",
    kind: "permission",
  },
  "update:documents": {
    name: "Editar documentos",
    description:
      "Permite editar documentos nos campos e estados autorizados pelo módulo. Não contorna validações nem concede operações com features próprias.",
    module: "Documentos",
    kind: "permission",
  },
  "delete:documents": {
    name: "Excluir documentos",
    description:
      "Permite excluir documentos, respeitando vínculos, estados e regras de integridade. Não autoriza excluir registros de outros módulos.",
    module: "Documentos",
    kind: "permission",
  },
  "create:collection_items": {
    name: "Cadastrar itens do acervo",
    description:
      "Permite cadastrar itens do acervo, respeitando as validações e os vínculos exigidos pelo módulo. Não concede edição ou exclusão de registros existentes.",
    module: "Itens do acervo",
    kind: "permission",
  },
  "read:collection_items": {
    name: "Consultar itens do acervo",
    description:
      "Permite consultar itens do acervo conforme as regras de acesso do módulo. Não permite cadastrar, editar ou excluir registros.",
    module: "Itens do acervo",
    kind: "permission",
  },
  "read:collection_items:public": {
    name: "Consultar itens do acervo públicos",
    description:
      "Permite consultar itens do acervo disponibilizados para acesso público, respeitando os filtros de publicação e acesso. Não concede acesso interno nem operações de alteração.",
    module: "Itens do acervo",
    kind: "permission",
  },
  "update:collection_items": {
    name: "Editar itens do acervo",
    description:
      "Permite editar itens do acervo nos campos e estados autorizados pelo módulo. Não contorna validações nem concede operações com features próprias.",
    module: "Itens do acervo",
    kind: "permission",
  },
  "delete:collection_items": {
    name: "Excluir itens do acervo",
    description:
      "Permite excluir itens do acervo, respeitando vínculos, estados e regras de integridade. Não autoriza excluir registros de outros módulos.",
    module: "Itens do acervo",
    kind: "permission",
  },
  "read:audit_events": {
    name: "Consultar auditoria",
    description:
      "Permite consultar eventos, responsáveis, justificativas e comparações dos dados registrados na auditoria. Não permite editar ou excluir o histórico.",
    module: "Auditoria",
    kind: "permission",
  },
  "create:entry_items": {
    name: "Cadastrar vínculos de itens às entradas",
    description:
      "Permite cadastrar vínculos de itens às entradas, respeitando as validações e os vínculos exigidos pelo módulo. Não concede edição ou exclusão de registros existentes.",
    module: "Itens das entradas",
    kind: "permission",
  },
  "read:entry_items": {
    name: "Consultar vínculos de itens às entradas",
    description:
      "Permite consultar vínculos de itens às entradas conforme as regras de acesso do módulo. Não permite cadastrar, editar ou excluir registros.",
    module: "Itens das entradas",
    kind: "permission",
  },
  "update:entry_items": {
    name: "Editar vínculos de itens às entradas",
    description:
      "Permite editar vínculos de itens às entradas nos campos e estados autorizados pelo módulo. Não contorna validações nem concede operações com features próprias.",
    module: "Itens das entradas",
    kind: "permission",
  },
  "resolve:entry_items": {
    name: "Resolver vínculos de itens às entradas",
    description:
      "Permite registrar o desfecho de um item recebido, respeitando os documentos e as condições exigidos para a resolução.",
    module: "Itens das entradas",
    kind: "permission",
  },
  "void:entry_items": {
    name: "Invalidar vínculos de itens às entradas",
    description:
      "Permite invalidar um vínculo de entrada com justificativa, preservando seu histórico.",
    module: "Itens das entradas",
    kind: "permission",
  },
  "supersede:entry_items": {
    name: "Retificar vínculos de itens às entradas",
    description:
      "Permite retificar um vínculo de entrada por substituição, preservando o registro anterior e a justificativa.",
    module: "Itens das entradas",
    kind: "permission",
  },
  "close:entry_records": {
    name: "Encerrar registros de entrada",
    description:
      "Permite encerrar uma entrada quando seus vínculos e desfechos atendem às regras de encerramento.",
    module: "Entradas",
    kind: "permission",
  },
  "approve:acquisitions": {
    name: "Aprovar aquisições",
    description:
      "Permite aprovar aquisições e efetivar a incorporação dos itens vinculados quando os requisitos são atendidos.",
    module: "Aquisições",
    kind: "permission",
  },
  "create:item_movements": {
    name: "Cadastrar movimentações de itens",
    description:
      "Permite registrar a movimentação de um item e atualizar sua localização conforme as regras do acervo.",
    module: "Movimentações",
    kind: "permission",
  },
  "read:item_movements": {
    name: "Consultar movimentações de itens",
    description:
      "Permite consultar movimentações de itens conforme as regras de acesso do módulo. Não permite cadastrar, editar ou excluir registros.",
    module: "Movimentações",
    kind: "permission",
  },
  "void:item_movements": {
    name: "Invalidar movimentações de itens",
    description:
      "Permite invalidar movimentações com justificativa, respeitando a sequência e a integridade das localizações.",
    module: "Movimentações",
    kind: "permission",
  },
  "supersede:item_movements": {
    name: "Retificar movimentações de itens",
    description:
      "Permite retificar movimentações por substituição, preservando o histórico e respeitando a sequência de localizações.",
    module: "Movimentações",
    kind: "permission",
  },
  "create:acquisition_items": {
    name: "Cadastrar vínculos de itens às aquisições",
    description:
      "Permite cadastrar vínculos de itens às aquisições, respeitando as validações e os vínculos exigidos pelo módulo. Não concede edição ou exclusão de registros existentes.",
    module: "Itens das aquisições",
    kind: "permission",
  },
  "read:acquisition_items": {
    name: "Consultar vínculos de itens às aquisições",
    description:
      "Permite consultar vínculos de itens às aquisições conforme as regras de acesso do módulo. Não permite cadastrar, editar ou excluir registros.",
    module: "Itens das aquisições",
    kind: "permission",
  },
  "update:acquisition_items": {
    name: "Editar vínculos de itens às aquisições",
    description:
      "Permite editar vínculos de itens às aquisições nos campos e estados autorizados pelo módulo. Não contorna validações nem concede operações com features próprias.",
    module: "Itens das aquisições",
    kind: "permission",
  },
  "void:acquisition_items": {
    name: "Invalidar vínculos de itens às aquisições",
    description:
      "Permite invalidar vínculos de itens em aquisições, com justificativa e respeitando o estado da aquisição.",
    module: "Itens das aquisições",
    kind: "permission",
  },
  "create:loan_items": {
    name: "Cadastrar vínculos de itens aos empréstimos",
    description:
      "Permite cadastrar vínculos de itens aos empréstimos, respeitando as validações e os vínculos exigidos pelo módulo. Não concede edição ou exclusão de registros existentes.",
    module: "Itens dos empréstimos",
    kind: "permission",
  },
  "read:loan_items": {
    name: "Consultar vínculos de itens aos empréstimos",
    description:
      "Permite consultar vínculos de itens aos empréstimos conforme as regras de acesso do módulo. Não permite cadastrar, editar ou excluir registros.",
    module: "Itens dos empréstimos",
    kind: "permission",
  },
  "update:loan_items": {
    name: "Editar vínculos de itens aos empréstimos",
    description:
      "Permite editar vínculos de itens aos empréstimos nos campos e estados autorizados pelo módulo. Não contorna validações nem concede operações com features próprias.",
    module: "Itens dos empréstimos",
    kind: "permission",
  },
  "void:loan_items": {
    name: "Invalidar vínculos de itens aos empréstimos",
    description:
      "Permite invalidar vínculos de itens em empréstimos, com justificativa e respeitando o estado do empréstimo.",
    module: "Itens dos empréstimos",
    kind: "permission",
  },
  "cancel:loan_items": {
    name: "Cancelar vínculos de itens aos empréstimos",
    description:
      "Permite cancelar a participação de um item no empréstimo, conforme seu estado e as regras da operação.",
    module: "Itens dos empréstimos",
    kind: "permission",
  },
  "dispatch:loan_items": {
    name: "Expedir vínculos de itens aos empréstimos",
    description:
      "Permite registrar a expedição de itens vinculados a um empréstimo quando a direção e o estado permitem.",
    module: "Itens dos empréstimos",
    kind: "permission",
  },
  "receive:loan_items": {
    name: "Receber vínculos de itens aos empréstimos",
    description:
      "Permite registrar o recebimento de itens vinculados a um empréstimo quando a direção e o estado permitem.",
    module: "Itens dos empréstimos",
    kind: "permission",
  },
  "return:loan_items": {
    name: "Registrar devolução de vínculos de itens aos empréstimos",
    description:
      "Permite registrar a devolução de itens de um empréstimo, conforme sua direção e seu estado.",
    module: "Itens dos empréstimos",
    kind: "permission",
  },
  "approve:loans": {
    name: "Aprovar empréstimos",
    description:
      "Permite aprovar empréstimos que atendam aos requisitos de cadastro e de seus itens vinculados.",
    module: "Empréstimos",
    kind: "permission",
  },
  "activate:loans": {
    name: "Ativar empréstimos",
    description:
      "Permite ativar empréstimos aprovados quando os requisitos da operação são atendidos.",
    module: "Empréstimos",
    kind: "permission",
  },
  "close:loans": {
    name: "Encerrar empréstimos",
    description:
      "Permite encerrar empréstimos quando os itens vinculados atendem às condições de encerramento.",
    module: "Empréstimos",
    kind: "permission",
  },
  "create:loans": {
    name: "Cadastrar empréstimos",
    description:
      "Permite cadastrar empréstimos, respeitando as validações e os vínculos exigidos pelo módulo. Não concede edição ou exclusão de registros existentes.",
    module: "Empréstimos",
    kind: "permission",
  },
  "read:loans": {
    name: "Consultar empréstimos",
    description:
      "Permite consultar empréstimos conforme as regras de acesso do módulo. Não permite cadastrar, editar ou excluir registros.",
    module: "Empréstimos",
    kind: "permission",
  },
  "update:loans": {
    name: "Editar empréstimos",
    description:
      "Permite editar empréstimos nos campos e estados autorizados pelo módulo. Não contorna validações nem concede operações com features próprias.",
    module: "Empréstimos",
    kind: "permission",
  },
  "cancel:loans": {
    name: "Cancelar empréstimos",
    description:
      "Permite cancelar empréstimos nos estados permitidos, respeitando seus vínculos e exigindo justificativa.",
    module: "Empréstimos",
    kind: "permission",
  },
  "create:exhibitions": {
    name: "Cadastrar exposições",
    description:
      "Permite cadastrar exposições, respeitando as validações e os vínculos exigidos pelo módulo. Não concede edição ou exclusão de registros existentes.",
    module: "Exposições",
    kind: "permission",
  },
  "read:exhibitions": {
    name: "Consultar exposições",
    description:
      "Permite consultar exposições conforme as regras de acesso do módulo. Não permite cadastrar, editar ou excluir registros.",
    module: "Exposições",
    kind: "permission",
  },
  "read:exhibitions:public": {
    name: "Consultar exposições públicos",
    description:
      "Permite consultar exposições disponibilizados para acesso público, respeitando os filtros de publicação e acesso. Não concede acesso interno nem operações de alteração.",
    module: "Exposições",
    kind: "permission",
  },
  "update:exhibitions": {
    name: "Editar exposições",
    description:
      "Permite editar exposições nos campos e estados autorizados pelo módulo. Não contorna validações nem concede operações com features próprias.",
    module: "Exposições",
    kind: "permission",
  },
  "schedule:exhibitions": {
    name: "Agendar exposições",
    description:
      "Permite agendar exposições que atendam às condições de cadastro e às regras de datas.",
    module: "Exposições",
    kind: "permission",
  },
  "cancel:exhibitions": {
    name: "Cancelar exposições",
    description:
      "Permite cancelar exposições nos estados permitidos, registrando a justificativa da operação.",
    module: "Exposições",
    kind: "permission",
  },
  "delete:exhibitions": {
    name: "Excluir rascunhos de exposições",
    description:
      "Permite excluir exposições em rascunho, respeitando as regras de integridade. Não permite excluir indiscriminadamente exposições em outros estados.",
    module: "Exposições",
    kind: "permission",
  },
  "create:acquisitions": {
    name: "Cadastrar aquisições",
    description:
      "Permite cadastrar aquisições, respeitando as validações e os vínculos exigidos pelo módulo. Não concede edição ou exclusão de registros existentes.",
    module: "Aquisições",
    kind: "permission",
  },
  "read:acquisitions": {
    name: "Consultar aquisições",
    description:
      "Permite consultar aquisições conforme as regras de acesso do módulo. Não permite cadastrar, editar ou excluir registros.",
    module: "Aquisições",
    kind: "permission",
  },
  "update:acquisitions": {
    name: "Editar aquisições",
    description:
      "Permite editar aquisições nos campos e estados autorizados pelo módulo. Não contorna validações nem concede operações com features próprias.",
    module: "Aquisições",
    kind: "permission",
  },
  "cancel:acquisitions": {
    name: "Cancelar aquisições",
    description:
      "Permite cancelar aquisições nos estados permitidos, preservando seu histórico e justificativa.",
    module: "Aquisições",
    kind: "permission",
  },
  "create:entry_records": {
    name: "Cadastrar registros de entrada",
    description:
      "Permite cadastrar registros de entrada, respeitando as validações e os vínculos exigidos pelo módulo. Não concede edição ou exclusão de registros existentes.",
    module: "Entradas",
    kind: "permission",
  },
  "read:entry_records": {
    name: "Consultar registros de entrada",
    description:
      "Permite consultar registros de entrada conforme as regras de acesso do módulo. Não permite cadastrar, editar ou excluir registros.",
    module: "Entradas",
    kind: "permission",
  },
  "update:entry_records": {
    name: "Editar registros de entrada",
    description:
      "Permite editar registros de entrada nos campos e estados autorizados pelo módulo. Não contorna validações nem concede operações com features próprias.",
    module: "Entradas",
    kind: "permission",
  },
  "receive:entry_records": {
    name: "Receber registros de entrada",
    description:
      "Permite confirmar o recebimento de uma entrada em rascunho quando seus dados atendem às regras da operação.",
    module: "Entradas",
    kind: "permission",
  },
  "cancel:entry_records": {
    name: "Cancelar registros de entrada",
    description:
      "Permite cancelar registros de entrada nos estados permitidos, respeitando seus vínculos e registrando justificativa.",
    module: "Entradas",
    kind: "permission",
  },
  "create:item_documents": {
    name: "Cadastrar vínculos de documentos aos itens",
    description:
      "Permite cadastrar vínculos de documentos aos itens, respeitando as validações e os vínculos exigidos pelo módulo. Não concede edição ou exclusão de registros existentes.",
    module: "Documentos dos itens",
    kind: "permission",
  },
  "read:item_documents": {
    name: "Consultar vínculos de documentos aos itens",
    description:
      "Permite consultar vínculos de documentos aos itens conforme as regras de acesso do módulo. Não permite cadastrar, editar ou excluir registros.",
    module: "Documentos dos itens",
    kind: "permission",
  },
  "read:item_documents:public": {
    name: "Consultar vínculos de documentos aos itens públicos",
    description:
      "Permite consultar vínculos de documentos aos itens disponibilizados para acesso público, respeitando os filtros de publicação e acesso. Não concede acesso interno nem operações de alteração.",
    module: "Documentos dos itens",
    kind: "permission",
  },
  "update:item_documents": {
    name: "Editar vínculos de documentos aos itens",
    description:
      "Permite editar vínculos de documentos aos itens nos campos e estados autorizados pelo módulo. Não contorna validações nem concede operações com features próprias.",
    module: "Documentos dos itens",
    kind: "permission",
  },
  "delete:item_documents": {
    name: "Excluir vínculos de documentos",
    description:
      "Permite excluir o vínculo entre um item e um documento. Não exclui o documento original.",
    module: "Documentos dos itens",
    kind: "permission",
  },
  "create:item_media": {
    name: "Cadastrar vínculos de mídias aos itens",
    description:
      "Permite cadastrar vínculos de mídias aos itens, respeitando as validações e os vínculos exigidos pelo módulo. Não concede edição ou exclusão de registros existentes.",
    module: "Mídias dos itens",
    kind: "permission",
  },
  "read:item_media": {
    name: "Consultar vínculos de mídias aos itens",
    description:
      "Permite consultar vínculos de mídias aos itens conforme as regras de acesso do módulo. Não permite cadastrar, editar ou excluir registros.",
    module: "Mídias dos itens",
    kind: "permission",
  },
  "read:item_media:public": {
    name: "Consultar vínculos de mídias aos itens públicos",
    description:
      "Permite consultar vínculos de mídias aos itens disponibilizados para acesso público, respeitando os filtros de publicação e acesso. Não concede acesso interno nem operações de alteração.",
    module: "Mídias dos itens",
    kind: "permission",
  },
  "update:item_media": {
    name: "Editar mídias dos itens",
    description:
      "Permite editar os vínculos de mídia, incluindo capa, ordem, legenda, acessibilidade e publicação, respeitando as regras do item e da mídia. Não permite editar o arquivo original.",
    module: "Mídias dos itens",
    kind: "permission",
  },
  "delete:item_media": {
    name: "Excluir vínculos de mídia",
    description:
      "Permite excluir o vínculo entre um item e uma mídia. Não exclui o arquivo do cadastro de mídias.",
    module: "Mídias dos itens",
    kind: "permission",
  },
  "create:item_agent_roles": {
    name: "Cadastrar participações e atribuições de agentes nos itens",
    description:
      "Permite cadastrar participações e atribuições de agentes nos itens, respeitando as validações e os vínculos exigidos pelo módulo. Não concede edição ou exclusão de registros existentes.",
    module: "Participações e atribuições",
    kind: "permission",
  },
  "read:item_agent_roles": {
    name: "Consultar participações e atribuições de agentes nos itens",
    description:
      "Permite consultar participações e atribuições de agentes nos itens conforme as regras de acesso do módulo. Não permite cadastrar, editar ou excluir registros.",
    module: "Participações e atribuições",
    kind: "permission",
  },
  "update:item_agent_roles": {
    name: "Editar participações e atribuições de agentes nos itens",
    description:
      "Permite editar participações e atribuições de agentes nos itens nos campos e estados autorizados pelo módulo. Não contorna validações nem concede operações com features próprias.",
    module: "Participações e atribuições",
    kind: "permission",
  },
  "delete:item_agent_roles": {
    name: "Excluir participações e atribuições de agentes nos itens",
    description:
      "Permite excluir participações e atribuições de agentes nos itens, respeitando vínculos, estados e regras de integridade. Não autoriza excluir registros de outros módulos.",
    module: "Participações e atribuições",
    kind: "permission",
  },
  "create:item_identifiers": {
    name: "Cadastrar identificadores dos itens",
    description:
      "Permite cadastrar identificadores dos itens, respeitando as validações e os vínculos exigidos pelo módulo. Não concede edição ou exclusão de registros existentes.",
    module: "Identificadores",
    kind: "permission",
  },
  "read:item_identifiers": {
    name: "Consultar identificadores dos itens",
    description:
      "Permite consultar identificadores dos itens conforme as regras de acesso do módulo. Não permite cadastrar, editar ou excluir registros.",
    module: "Identificadores",
    kind: "permission",
  },
  "update:item_identifiers": {
    name: "Editar identificadores dos itens",
    description:
      "Permite editar identificadores dos itens nos campos e estados autorizados pelo módulo. Não contorna validações nem concede operações com features próprias.",
    module: "Identificadores",
    kind: "permission",
  },
  "delete:item_identifiers": {
    name: "Excluir identificadores dos itens",
    description:
      "Permite excluir identificadores dos itens, respeitando vínculos, estados e regras de integridade. Não autoriza excluir registros de outros módulos.",
    module: "Identificadores",
    kind: "permission",
  },
} as const satisfies Record<string, FeatureDefinition>;

export type FeatureCode = keyof typeof featureCatalog;
