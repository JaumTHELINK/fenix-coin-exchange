# Regras de negócio

## Fênix Coin (FC)

- FC é creditado ao usuário quando um administrador ou um operador do ponto de coleta registra a entrega de material reciclável, conforme as taxas em `material_rates` (`quantity_per_fenix` / `fenix_per_unit`).
- O extrato (`transactions`) é imutável: não há atualização nem exclusão de lançamentos.
- Saldo, nível e volumes reciclados **nunca** podem ser alterados diretamente pelo usuário — triggers de proteção revertem qualquer tentativa; somente administradores e as funções financeiras internas alteram esses campos.
- Lançamentos do admin passam por `admin_record_transaction`, que grava extrato e saldo na mesma operação e calcula a reciclagem no servidor.
- Níveis do usuário são derivados do total reciclado em **kg**; litros e unidades aparecem separados e não contam para o nível.
- A unidade é gravada em cada lançamento (`transactions.unit`). Só lançamentos antigos sem unidade usam `material_rates` pelo nome e, sem correspondência, aparecem como kg (`src/lib/recycling.ts`).

## Operador de ponto de coleta

- O administrador vincula a pessoa a um ou mais pontos em Admin → Pontos de Coleta.
- O operador só credita nos próprios pontos, nunca para si, e não acessa o painel admin. Cada crédito guarda quem registrou.
- O reciclador é identificado pelo QR/código de Meu Perfil ou pelo CPF/CNPJ.

## Metas, conquistas e ranking

- Meta mensal e ranking contam FC ganhos com reciclagem; bônus e estornos não entram.
- No ranking, o nome só aparece para os demais com autorização da pessoa (`show_in_ranking`, desligado por padrão).

## Resgates

1. Usuário escolhe o produto e a quantidade (1 a 100, limitada ao estoque disponível).
2. `redeem_store_product` valida: conta ativa, produto e loja ativos, não resgatar da própria loja, estoque suficiente e saldo suficiente.
3. A linha do cliente é travada (`FOR UPDATE`) durante a operação — resgates simultâneos são serializados, impedindo gasto duplo.
4. Efeitos: debita o saldo do cliente, lança `debit/resgate` no extrato, credita `pending_balance` do lojista, decrementa o estoque e cria o pedido com status `pendente`.
5. Estoque vazio/nulo significa **ilimitado**; estoque zero bloqueia o resgate ("Esgotado").

## Pedidos (lojista)

- Pedidos pendentes ficam destacados; entregues com mais de 1 dia são arquivados na visão da loja.
- Filtros por data, cliente, produto e status.
- Cada pedido pendente tem um código de retirada, visível só ao cliente. Lojista (loja) ou operador/admin (produtos do sistema) lê o código para confirmar a entrega; a confirmação manual continua disponível.
- Apenas pedidos **pendentes** podem ser cancelados. O cancelamento estorna o valor exato ao cliente (`credit/estorno`), reverte o `pending_balance` do lojista e devolve o estoque.
- Somente o dono da loja ou um administrador altera pedidos daquela loja, sempre por `deliver_store_order` ou `cancel_store_order`; edição direta da tabela é bloqueada.
- Se um pedido antigo já teve o valor liberado, o cancelamento desconta do saldo do lojista e é recusado quando não há saldo suficiente.
- Histórico é mantido por **2 anos**; registros mais antigos são removidos automaticamente, exceto pedidos com valor ainda pendente para o lojista.

## Recebíveis do lojista (5º dia útil)

- Vendas entram como `pending_balance` do lojista, não como saldo disponível.
- Um job diário às 09:00 UTC chama `release_pending_if_due()`; no **5º dia útil do mês** o valor dos pedidos **entregues** vira saldo disponível, com lançamento `credit/venda` ("Liberação de vendas pendentes").
- Pedidos ainda não entregues continuam pendentes até a primeira liberação depois da entrega. `orders.released_at` registra o que já foi pago.
- O cálculo considera apenas dias de semana (feriados nacionais não são tratados).
- Lojistas também podem gastar seus FC em outras lojas parceiras, usando o saldo do próprio perfil.

## Cadastro e validações (`src/lib/validation.ts`)

- CPF: máscara e validação dos dígitos verificadores; rejeita sequências repetidas.
- Telefone: máscara `(99) 9999-9999` para fixo e `(99) 99999-9999` para celular.
- Senha: mínimo 8 caracteres, com maiúscula, minúscula, número e caractere especial — exibida como checklist em tempo real no cadastro.
- Usuários podem ser bloqueados pelo campo `is_active` do perfil. Só outro administrador ativo muda esse campo; ninguém altera o próprio.
