# Changelog

## v1.26.12.5 — 2026-12-29
- Aparelho sem avisos ativados mostra uma faixa que leva direto ao lugar de ligar

## v1.26.12.4 — 2026-12-29
- Compra parcelada em andamento: informe a parcela atual e escolha a fatura em que ela cai
- Fatura: mostra os ajustes lançados e deixa removê-los para não contar o mesmo gasto duas vezes
- Avisos com o app fechado vêm ligados: é só aceitar o pedido de notificação do navegador

## v1.26.12.3 — 2026-12-29
- Parcelamentos e Linha do tempo: a parcela conta como paga assim que a fatura do cartão (ou a parcela no boleto/débito) é paga

## v1.26.12.2 — 2026-12-28
- Contas fixas no cartão (ração, fórmula...): dá para mudar o valor de um mês em Contas, na Fatura e na importação
- Início: próximas contas mostra os próximos 30 dias, por vencimento e com o total de cada dia
- Celular: Cartões e Chat na barra de baixo; calculadora e voz foram para o botão +, sem botões flutuando em cima dos valores
- Fatura: conferir com o banco ficou no topo e o arquivo do Nubank já escolhe o cartão e o mês
- Gastos: atalhos por cartão, ajustes da fatura no fim e tabela no computador
- Início no computador em duas colunas; menu lateral com as telas principais no topo
- Cartões: nome legível em cor clara; orçamentos estourados em um aviso só; aumentos muito grandes aparecem em reais
- Fatura: avisa quando o arquivo do banco está incompleto, antes de sugerir ajuste
- Parcelas no cartão: uma por fatura, sem pular nem dobrar mês (as já lançadas em faturas abertas e futuras foram acertadas)
- Importar fatura: separa em "Vão entrar", "Confira" e "Já no CFP", mostrando o lançamento do CFP ao lado do que veio do banco
- Importar fatura do Nubank: o cartão e o mês são escolhidos pelo nome do arquivo (importante para quem tem dois cartões)
- Importar e Conferir fatura: reconhecem gasto lançado com centavos de diferença ou arredondado, e conta fixa com nome um pouco diferente

## v1.26.12.1 — 2026-12-28
- Menu do computador: Início fica sempre no topo, acima dos favoritos

## v1.26.11.19 — 2026-11-23
- Novo ícone do CFP no app instalado, na aba do navegador e nas telas de entrada
- Entrar, Criar conta e Nova senha: olho para mostrar ou esconder a senha digitada
- Mais: "Sair do app" ocupa a linha inteira, mais fácil de tocar

## v1.26.11.18 — 2026-11-23
- Corrigido o erro "new row violates row-level security policy" ao trocar a foto de perfil

## v1.26.11.17 — 2026-11-16
- Transferir entre contas (Saldos bancários → Transferir): move o dinheiro do Itaú para o Nubank, por exemplo, sem virar gasto nem entrada. Toque numa transferência para desfazer
- Cofrinho ligado ao banco: ao depositar ou retirar, escolha a conta de onde sai ou para onde volta e o saldo do banco acompanha
- Cofrinho que rende: em Editar cofrinho, escolha % do CDI ou taxa fixa ao ano. Todo mês fechado o CFP lança o rendimento estimado; "Ajustar ao saldo do banco" acerta com o valor real
- Ler do PDF: comprovante ou boleto em PDF também preenche o lançamento (com texto lê na hora; escaneado passa pela leitura de imagem)
- Ler da foto sem internet: depois da primeira leitura (ou baixado em segundo plano), o leitor fica guardado no aparelho
- Chat: "Mensagens anteriores" carrega a conversa toda, não só as últimas 200
- Verificação em duas etapas (Minha conta → Segurança e privacidade): o login passa a pedir também o código do app autenticador
- Termos de uso e Política de privacidade, com aceite na criação da conta; "Baixar meus dados" e "Excluir minha conta" em Segurança e privacidade

## v1.26.11.16 — 2026-11-16
- Nova tela Fatura do cartão (Mais → Fatura do cartão, ou tocando na fatura em Cartões e Contas): compras, parcelas, contas fixas, estornos e saldo anterior separados, por categoria, com período de compras e vencimento; setas para andar entre as faturas
- Conferir com o banco: abra o CSV ou OFX da fatura e o CFP casa linha a linha. Mostra o que falta (lançar um ou todos), valor diferente (usar o do banco), o que só está no CFP (excluir ou passar para a próxima fatura), conta fixa com preço novo (reajustar) e marca os que batem como conferidos
- Sobrou diferença (IOF, juros, arredondamento)? "Lançar ajuste" acerta a fatura com o valor exato; também dá para só digitar o total do app do banco
- Favoritos: toque na estrela de uma tela no Mais (ou passe o mouse no menu lateral) e ela vai para o topo do Mais e do menu do computador; fica salvo na sua conta e vale em todos os aparelhos
- Início: "Onde mais gastou" sempre à vista, com o gráfico das categorias do mês e, em cada uma, a % do total e quanto subiu ou caiu contra o mês anterior
- Organizar por recebimento (Configurações → Carteira): Contas abre separada por salário, com quanto entra, as contas, o que falta pagar e a sobra de cada um; o resumo do mês todo continua no topo. No Início, Por recebimento sobe para perto do topo e destaca o próximo
- "Paga com" na conta fixa e no cartão: escolha qual salário paga (ou deixe no automático, pelo dia do vencimento); acompanha os reajustes do salário
- Aviso quando um salário que ainda vai cair não cobre as contas dele
- Suas preferências de tela agora vão junto com a sua conta: gastos já revisados, avisos lidos e dispensados, sugestões ignoradas, vistas (lista, quadro, tabela), agrupamentos, seções abertas e valores das calculadoras valem em todos os aparelhos (migration 049)
- Fatura conferida: na tela Fatura, "Marcar fatura como conferida" guarda a conferência para o casal; em Contas a fatura ganha o selo e, se já fechou e não foi conferida, o detalhe avisa antes de pagar
- Notificação "fatura fechou" abre direto a conferência da fatura
- Conta fixa no cartão com valor diferente na fatura: "Só nesta" usa o valor do banco só nessa fatura (também nas variáveis); "Reajustar" muda dali em diante
- IOF, juros, anuidade, tarifas e o "Ajuste da fatura" entram na categoria Tarifas e ajustes, criada sozinha na primeira vez
- Cartão que fecha no fim do mês (Nubank): compras do dia do fechamento em diante e as parcelas que o banco data nesse dia aparecem no mês seguinte, junto com o resto da fatura, em Gastos, Início, Resumo, Fechamento e Relatórios. Vale para o que já está lançado

## v1.26.11.15 — 2026-11-14
- Lançar por voz em destaque: botão grande no painel de lançamento, botão de microfone na tela e "Falar o gasto" ao segurar o +
- Fale do seu jeito e em qualquer ordem: "gastei cento e vinte no cartão do Nubank com mercado ontem", "no Inter 50 reais de uber", "tv 2 mil em 10 vezes"
- Entende o nome do cartão mesmo com mais de uma palavra ou dito diferente ("banco inter", "nu bank"; dois Nubank com apelido: "nubank joi", só "joi" ou "elly"), "no crédito" usa o cartão padrão, e datas como "dia 5", "5 de outubro" ou "sexta passada"
- Mostra o que está ouvindo enquanto você fala; botão de voz pode ser escondido em Configurações
- Bot do WhatsApp: mande "mercado 50 nubank" ou encaminhe a notificação do banco e o gasto entra; "desfazer" apaga, "resumo" mostra o mês (Configurações → WhatsApp)
- Notificação do banco: copie ou compartilhe "Compra de R$ 50 aprovada em..." e o lançamento sai preenchido (botão Colar); com o final do cartão cadastrado, cai no cartão certo
- Início: previsão de quanto sobra no fim do mês no ritmo atual e quanto dá para gastar por dia
- Avisos novos: gasto fora do padrão ("Uber de R$ 98, costuma ser R$ 25"), categoria acelerada antes de estourar e mês que vai fechar no vermelho
- Resumo da semana no domingo às 19h: quanto gastaram, onde e quem mais gastou e as contas da semana
- Parcelamentos: editar descrição, valor, número de parcelas, data, cartão e categoria
- Chat: abrir a conversa marca como lida em todos os aparelhos e não chega notificação do que você já está vendo

## v1.26.11.14 — 2026-11-11
- Telas mais enxutas: um resumo só no topo, o resto em seções que abrem com um toque (e lembram se ficaram abertas)
- No computador as telas ficam numa coluna central mais larga, com metas, desejos, cartões, viagens, desafios, dívidas e benefícios em grade; quadro e tabela usam a largura toda
- Contas: abas Do mês e Cadastradas; recebimentos viram atalhos; cofrinhos e crédito do mês em "Mais do mês"
- Gastos: só "Novo" no topo, Selecionar e Importar no menu ⋮, filtros num botão com contador; dinheiro livre e revisão em linhas compactas
- Entradas: abas Do mês, Fixas e A receber. Cartões: fatura aberta em destaque, próximas faturas e gráfico recolhidos
- Planejamento: abas Projeção e Eventos; "Posso comprar?" abre por botão no topo
- Início: avisos e próximas contas no topo, análises em "Mais análises". Relatórios e Fechamento com seções recolhidas
- Configurações organizadas em seções com o estado atual de cada uma no título

## v1.26.11.13 — 2026-11-11
- Notificações: aviso de gasto novo, fatura que fechou, resumo do mês e saldos voltam a chegar
- Notificações chegam na hora, mesmo com o celular em economia de bateria

## v1.26.11.12 — 2026-11-11
- Quadro (kanban) em Contas (Atrasada, Vence em 7 dias, Depois, Paga), na Lista de desejos (Quero, Juntando, Dá pra comprar, Comprei) e no Revisar: arraste o cartão para mudar de coluna
- Gastos: agrupar por dia, categoria, estabelecimento ou pessoa; no computador, visão em tabela com colunas ordenáveis e edição direto na célula
- Linha do tempo: parcelas e dívidas em barras até a última parcela, com o mês em que a renda volta a ficar livre, e contas fixas com os reajustes
- Relatórios: aba Mapa com as categorias em blocos; toque numa categoria para ver os estabelecimentos
- Retrospectiva: calor do ano inteiro, dia a dia. Calendário: visão por semana
- Selo com a foto de quem lançou em gastos e entradas, e tela Histórico com tudo o que cada um fez na carteira
- Dinheiro livre: cada um tem um valor pessoal no mês; o que é lançado nele aparece para o outro só no total
- Metas do casal com check-in ("como estamos?") e aviso quando faz tempo que não conversam sobre a meta
- Fechamento com o combinado do mês: pauta pronta, a decisão de cada um e o lembrete do combinado anterior
- Sobra automática: uma parte da sobra do mês fechado vai sozinha para o cofrinho escolhido (com desfazer)
- Aviso quando uma assinatura ou cobrança que se repete sobe de preço, e lista em Assinaturas
- Lançamento mostra quanto tempo de trabalho o gasto custa (configure o ganho em Configurações ou na calculadora de horas)

## v1.26.11.11 — 2026-11-09
- Gasto no Pix/débito/dinheiro pode ser descontado de um cofrinho: vira retirada no cofrinho, acompanha edição e exclusão do gasto e continua contando no mês

## v1.26.11.10 — 2026-11-07
- Contas do mês: as que faltam pagar ficam no topo; as pagas descem para um grupo "Pagas" que abre e fecha
- Contas: barra de progresso do que já foi pago, filtros A pagar, Vencidas e Pagas, ordem por vencimento ou valor e conta vencida destacada em vermelho
- Contas: "Selecionar" para marcar várias e pagar todas de uma vez (desfazer volta todas)
- Conta fixa guarda a chave Pix ou o código do boleto, copiado com um toque na hora de pagar; colar o código do boleto ou Pix no pagamento preenche o valor sozinho
- Divisão entre os membros por percentual (ex.: 60/40), com atalho para calcular pela renda lançada no mês
- Ícone do app e menu mostram quantas contas estão vencidas ou vencem em até 3 dias
- Atalho "Contas do mês" ao segurar o ícone do app; compartilhar um CSV/OFX com o app abre a importação
- No computador: Ctrl+K abre a busca, que também leva para as telas pelo nome; arrastar CSV/OFX para a janela abre a importação e foto/PDF vira lançamento com comprovante; tela de Contas em duas colunas
- Vibração curta ao pagar ou desfazer deslizando

## v1.26.11.9 — 2026-11-05
- Avisos do app: mensagens da equipe aparecem em Notificações (aba "Avisos do app"), no sino e, quando importantes, numa janela de destaque
- Telas em manutenção mostram um aviso no lugar do conteúdo
- Configurações → Notificações: nova preferência "Avisos do app" para receber esses avisos no celular
- Mensagens e lançamentos de uma conta excluída passam a aparecer como "Conta excluída"

## v1.26.11.8 — 2026-11-05
- Contas fixas cadastradas: seguem o mês escolhido no topo (conta com data final some depois dela e vai para Encerradas, com etiqueta); total no fim da lista com as contas que valem naquele mês

## v1.26.11.7 — 2026-11-05
- Sair do app em vermelho como última opção da seção App (menu lateral e Mais), com confirmação; Sair em Minha conta e Configurações usa a mesma confirmação
- Valores com máscara: digite só os números e os centavos entram sozinhos (3450 vira 34,50; 56789 vira 567,89) em gastos, parcelados, entradas, contas e demais campos de dinheiro
- Posso comprar? (Planejamento): corrigido o valor que não mudava a previsão quando o dia a dia estava incluído; agora diz se cabe, aperta ou não cabe, mostra a sobra antes → depois em cada mês com parcela e traz o "Como ler"
- Passo a passo para quem começa: tour pelos botões principais (abre sozinho em carteira nova; reabre em Passo a passo, abaixo de Configurações no Mais e no menu lateral) e checklist de Primeiros passos no Início
- Avisos do celular não saem mais para contas já pagas: o app espera carregar os pagamentos antes de avisar
- Celulares com fonte grande: a tela não rola mais de lado, a barra de baixo e o botão + ficam no lugar e os cartões de Por recebimento, Gastos, Mais, Calendário e Cofrinhos se ajustam

## v1.26.11.6 — 2026-11-04
- Início no computador em mosaico: cada bloco ocupa só a própria altura e o seguinte encaixa logo abaixo, sem buracos entre as colunas; avisos e dica viram blocos de coluna
- Indicar o CFP (Mais e Configurações → Perfil): mensagem pronta com o link do app para WhatsApp, Telegram, Facebook, X, LinkedIn, e-mail, copiar ou o menu do aparelho (Instagram e outros)
- Convidar para a carteira pelas mesmas redes: o link do convite abre direto em Criar conta e chega na tela da carteira com o código já preenchido (quem já tem carteira cai em Configurações → Entrar com código)
- Entrada fixa no Nº dia útil (5º dia útil: segunda a sábado, sem feriados nacionais) e que cai no mês seguinte (salário do mês pago no outro) (migration 038)
- Por recebimento mostra a data real em que cada entrada cai (20/11 Adiantamento, 05/12 Salário · 5º dia útil), em ordem
- Por recebimento: com salário no mês seguinte, troca entre No mês (o salário do mês anterior que cai neste, com as contas que ele paga) e Competência (entradas e contas deste mês); a escolha fica no aparelho
- Próximo recebimento, saldo dia a dia, calendário e aviso de entrada não confirmada usam a data real da entrada

## v1.26.11.5 — 2026-11-04
- Comprovante: "Ler da foto" lê valor, data e loja do cupom fiscal ou do comprovante de Pix no próprio aparelho; foto compartilhada com o app já é lida sozinha
- Aviso no celular quando a fatura do cartão fecha, com o total e o vencimento; toque abre os gastos da fatura (migration 037 e nova versão da função push)
- Entrada fixa com valor variável (comissão, freela, hora extra): ao marcar como recebida informa quanto veio e, com 3 meses ou mais, a previsão vira a média
- Lembrete aos domingos (e aviso no app) quando algum saldo bancário está sem atualizar há mais de uma semana, desligável em Configurações → Notificações (migration 037)
- Puxar a tela para baixo atualiza só os dados, sem recarregar o app inteiro
- Bloqueio: o app descarregado pelo celular em segundo plano respeita o tempo contado desde que você saiu
- Dívidas mostra os parcelados no boleto/débito e soma no saldo devedor; mudar o mês da dívida leva junto os pagamentos já marcados; parcela no boleto avisa quando vence
- Pagamento some junto com o gasto da parcela ou a conta fixa excluída (migration 037)
- Menos carga ao trocar de mês (médias das contas variáveis só recarregam quando um pagamento muda) e exclusões de outras carteiras não recarregam mais a tela
- Início: botão Compacto só com ícone no topo; Fluxo do mês sem nomes sobrepostos; valor lido do texto rápido sai com centavos (49,80)
- Build confere no Supabase se as migrations usadas pelo código foram aplicadas e para o deploy se faltar alguma; testes de tela com Playwright e CI no GitHub

## v1.26.11.4 — 2026-11-04
- Calculadoras → 13º salário: em duas parcelas (a 1ª sem desconto, a 2ª com todo o INSS e o IR) ou parcela única, com meses trabalhados, dependentes e média de extras; põe no Planejamento todo ano
- Resumo mensal: Fluxo do mês, de onde vem o dinheiro (cada entrada) e para onde vai (faturas, contas fixas, à vista e sobra)
- Saldos e patrimônio: bancos + cofrinhos + a receber − dívidas − parcelas futuras, com uma foto por mês e o gráfico da evolução (migration 035)
- Parcelamentos: Parcelas liberando, com uma cor por compra nos próximos 12 meses
- Cartões: gráfico da fatura aberta dia a dia, o real até hoje e a prevista até o fechamento
- Relatórios: Comparar meses por categoria (contra o mês anterior ou a média) e Onde mais gastam (ranking das lojas)
- Gastos: segurar uma linha (ou Selecionar) escolhe vários para trocar a categoria, pôr ou tirar marcador e excluir de uma vez
- Gastos: Revisar, um gasto por vez, os sem categoria e os lançados pelo outro membro, com opção de virar regra
- Regras de categoria da carteira em Configurações (texto da descrição → categoria), usadas no lançamento, na revisão e na importação; a memória da importação, antes só no aparelho, passa para elas (migration 035)
- Gastos por fatura: Conferir marca item a item o que bate com a fatura do banco, para os dois verem (migration 035)
- Telas com esqueleto enquanto carregam o mês; atalhos no computador: N lança gasto, / abre a busca, ← e → trocam o mês
- Viagens (modo viagem): com uma viagem ativa os gastos lançados ganham o marcador dela e o lançamento converte da moeda de lá com cotação e IOF; total, por dia, orçamento e categorias da viagem (migration 035)
- Lista de desejos: prioridade, preço, link e cofrinho; mostra em quantos meses junta com a sobra prevista, abre o Posso comprar? e lança o gasto ao comprar (migration 035)
- Aviso no celular no dia 1 com o total do mês que fechou e a categoria que mais pesou, desligável em Configurações → Notificações (migration 035 e nova versão da função push)
- Fechamento em PDF; o PDF sai sempre em cores claras
- Por recebimento (Início e Contas) mostra a data do recebimento no mês (05/11, 20/11) no lugar de "Dia 5"
- Bloqueio do app: recarregar puxando a tela ou o celular reabrir o app não trava mais antes do tempo escolhido
- Parcelado no boleto/débito (empréstimo, carnê) aparece em Contas no dia de cada parcela, entra no a pagar e no Por recebimento e pode ser marcado como pago (migration 036)
- Dívidas: editar a 1ª parcela, o nº de parcelas, o valor ou o dia acerta também a conta fixa ligada (antes ficava no mês antigo); para corrigir uma já salva, basta abrir a dívida e salvar de novo
- Início: modo Compacto (só o resumo e os avisos), saldo que corre até o valor novo e aviso do modo viagem; valores alinhados em coluna e cor da categoria nas listas de gastos, busca e calendário

## v1.26.11.3 — 2026-11-03
- Gastos: no filtro Cartão, ver por fatura (a que vence no mês ou a seguinte), com o período de compras do cartão e as contas fixas da fatura; compra no dia do fechamento aparece na fatura certa sem voltar o mês. Em Cartões, tocar em "Fatura de…" abre essa lista

## v1.26.11.2 — 2026-11-02
- Aviso no celular quando outro membro lança gasto (parcelado avisa uma vez, importação manda um resumo), desligável em Configurações → Notificações (migration 034 e nova versão da função push)
- Compartilhar foto ou PDF com o app abre o lançamento de gasto com o comprovante anexado (o texto compartilhado continua preenchendo o lançamento)
- Comprovante lançado sem internet fica guardado no aparelho e sobe junto com o gasto quando a conexão volta
- Com o bloqueio ligado, a tela é coberta ao sair do app (a prévia do seletor de apps não mostra valores) e a biometria é pedida de novo ao voltar
- Relatórios → Inflação: Preço do que mais compram, com a variação das compras que se repetem com a mesma descrição nos últimos 12 meses

## v1.26.11.1 — 2026-11-02
- Início no tema claro: o bloco do saldo segue o tema e a cor principal (antes ficava escuro); o mesmo na Retrospectiva
- Início: próximo recebimento no bloco do saldo (entrada fixa, em quantos dias e valor); a já recebida no mês fica de fora
- Esconder valores (olho do topo) passa a valer também nos textos de avisos e dicas e nos orçamentos por recebimento em Contas
- Comprovante no gasto: anexar foto ou PDF no lançamento, ver, trocar ou remover; o clipe aparece na lista de Gastos (migration 033, arquivos privados da carteira)
- Meta de sobra do mês (% das entradas) em Configurações: o Início mostra a sobra prevista contra a meta e avisa quando ela fica para trás (migration 033)
- Relatórios → Inflação: quanto subiu o custo de vida de vocês (gastos e contas fixas) por categoria, em 1 ano contra o IPCA ou contra o trimestre anterior
- Relatórios → Imposto de Renda: despesas dedutíveis do ano por categoria e por pessoa, com comprovantes e CSV; categoria marcada como dedutível em Configurações (Saúde e Educação já vêm marcadas, migration 033)
- Bloqueio do app neste aparelho: PIN e, se o celular tiver, digital ou rosto; escolhe em quanto tempo fora do app ele trava

## v1.26.10.15 — 2026-10-31
- Cartões: fechamento contado em dias antes do vencimento (Nubank, C6, Inter: 7; Itaú: 8), com o dia mudando conforme o mês; compra no dia do fechamento vai para a próxima fatura e, ao mudar o fechamento, os gastos da fatura aberta em diante são refeitos (migration 031)
- Estorno ou crédito: no lançamento de gasto marca "Estorno ou crédito" e o valor abate a fatura (ou o mês, no débito); a importação da fatura Nubank/OFX de cartão traz os estornos em vez de ignorar (migration 032)
- Fatura paga em parte: em Contas, pagar menos que o total leva o resto para a fatura seguinte, com os juros do rotativo estimados pela média do Banco Central (opcional)
- Cartões: Conferir com o banco compara o total da fatura no app do banco com o CFP, mostra a diferença e destaca compras com o valor dela ou repetidas
- Planejamento: Separar todo mês mostra quanto guardar por mês para as contas anuais e eventos planejados, com botão para criar o cofrinho
- Saldos bancários (nova tela): saldo de cada conta, total nos bancos e previsto no fim do mês pelo que falta pagar e receber
- Configurações: backup da carteira em JSON (baixar e restaurar)
- Busca por valor: em Gastos e na lupa do topo, "49,90" acha o valor exato e "49" acha de 49,00 a 49,99 (também com R$)

## v1.26.10.14 — 2026-10-30
- Calculadoras organizadas por assunto (Compras, Crédito e dívidas, Renda e reserva, Investir) num painel de escolha, abrindo na última usada; a reserva de emergência acha o cofrinho pelo nome
- Valores como 3.000 (ponto de milhar) passam a valer três mil em todos os campos
- Planejamento: gastos do dia a dia incluem as compras no cartão e usam os meses desde o início da carteira
- Correções: texto de Parcelamentos que liberam, campo de mês em Configurações e aviso do primeiro Fechamento
- Taxas do Banco Central atualizadas sozinhas nas calculadoras (CDI, poupança e médias de juros de empréstimo, cheque especial e rotativo), com volta às oficiais quando trocadas à mão
- Reajuste de conta fixa: corrigir pela inflação (IPCA dos últimos 12 meses) com um toque
- Início: só os 2 avisos mais graves, cada um pode ser dispensado até o mês seguinte; em telas largas os blocos ficam em duas colunas
- Lançamento rápido: digitar só o valor já preenche, e o texto escrito entra ao salvar sem precisar de Preencher
- Entradas e Relatórios com título fixo e abas abaixo, como nas outras telas; Resumo mensal com botões só de ícone no celular
- Botões do chat e da calculadora ficam à esquerda no celular, longe dos valores, e saem da frente ao rolar para baixo
- Campos de data e mês não vazam mais da tela nos formulários
- Configurações > Menu: mudar a ordem dos grupos do menu e do Mais, e levar um item para outro grupo (subir o primeiro ou descer o último)
- Segurança: convite da carteira só com login e códigos antigos trocados (migration 030); ao sair da conta, apaga do aparelho os dados dela; CSV exportado não vira fórmula no Excel; app não abre dentro de outros sites

## v1.26.10.13 — 2026-10-30
- Celular: arrastar para o lado em área vazia da tela troca o mês
- Calculadoras novas: empréstimo x Pix no crédito x cheque especial, rotativo e cheque especial (quanto tempo e juros até quitar), horas de trabalho, salário líquido (INSS e IR 2026, 13º e férias), quanto rende (CDB, LCI/LCA e poupança) e reserva de emergência

## v1.26.10.12 — 2026-10-30
- Calculadoras (nova tela): à vista x parcelado com rendimento do CDI (explica como funciona), quanto guardar por mês para uma meta e dividir conta
- Calculadora rápida no botão flutuante, junto do chat, com lançar o resultado; os dois botões podem ser escondidos em Configurações
- Menu lateral e Mais agrupados por assunto (Dia a dia, Compromissos, Metas e controle, Análise, App); Configurações: ordem e itens escondidos de cada grupo; Categorias, Blocos do Início e Menu recolhíveis
- Relatórios com abas para Resumo mensal e Retrospectiva; Entradas com aba A receber
- Busca e notificações abrem no próprio topo, sem trocar de tela
- Troca de tema saiu do topo: fica no menu lateral (computador) e em Configurações
- Mais cores de tema: índigo, rosa, vinho, ciano e grafite
- Gastos: filtro por cartão e aviso de gastos duplicados com opção de manter os dois
- Botão do chat com mais destaque

## v1.26.10.11 — 2026-10-30
- Acerto entre os membros (opcional, em Configurações): quem pagou cada gasto, se é dividido e quem deve quanto no Início
- Planejamento: Posso comprar? simula a compra (à vista ou parcelada) e mostra os meses que ficam negativos; eventos que repetem todo ano (13º, férias, IR)
- Parcelamentos: antecipar ou quitar parcelas com desconto
- Cartão: melhor dia de compra, aviso quando a fatura fecha e limite livre no lançamento
- Compartilhar texto ou comprovante com o app abre o lançamento preenchido; atalhos no ícone (gasto, parcelado, entrada)
- Lançar por voz no texto rápido
- Lembrete às 21h quando ninguém lançou gasto no dia (desligável em Configurações)
- Assinaturas: total por mês e por ano e mudança de preço; importação avisa quando a assinatura mudou de valor e não duplica conta fixa do cartão
- Importação de extrato marca como pagas as contas fixas que batem com o pagamento
- A receber, Dívidas e Desafios (novas telas) e Retrospectiva do ano
- Fechamento: guardar a sobra do mês num cofrinho; cofrinho de reserva de emergência mostra quantos meses de despesas cobre
- Botão do olho no topo esconde os valores
- Build de produção: limite de CSS por componente maior (deploy da 1.26.10.10 falhava)

## v1.26.10.10 — 2026-10-30
- Importação Nubank: parcelas que vêm datadas no último dia do mês anterior entram na fatura do arquivo, sem duplicar parcela no mês
- Reajuste de conta/entrada fixa: Enter no campo aplica o reajuste (antes salvava o valor antigo); no cartão começa na fatura aberta
- Contas: versão substituída por reajuste sai da lista (histórico fica no reajuste)
- Configurações: mês em que começou a usar a carteira; meses anteriores ficam fora da navegação, fechamento e comparações, parcelas seguem valendo
- Apresentação nova: menu com Funções, Como funciona, Dúvidas e Contato, animações e sempre no tema escuro azul (login também)
- Sair da conta volta para a apresentação
- Gasto no benefício mostra o saldo restante e não deixa passar dele

## v1.26.10.9 — 2026-10-29
- Blocos do Início: esconder, arrastar para ordenar e recolher tocando no título; preferências salvas na conta, valem em todo aparelho
- Conta variável: ao pagar mostra a média e as últimas contas, com alerta quando o valor vem 30% acima da média
- Compras que se repetem todo mês viram sugestão de conta fixa em Contas e nos avisos
- Resumo mensal exporta CSV do mês (gastos, entradas, contas) e PDF pela impressão
- Busca geral (lupa no topo): gastos e entradas de todos os meses por descrição, categoria, #marcador ou valor, mais cadastros
- Marcadores no parcelado e na importação
- Aviso de vencimento com o app fechado usa a média da conta variável
- Chat: editar e apagar as próprias mensagens

## v1.26.10.8 — 2026-10-29
- Início reorganizado: Por recebimento, Próximas contas e saldos no alto; avisos e saldo dia a dia depois de Quem gastou o quê
- Ordem dos blocos do Início personalizável em Configurações

## v1.26.10.7 — 2026-10-29
- Página de apresentação antes do login, com botões para entrar e criar conta
- Calendário do mês: contas, entradas e gastos por dia, com cor pelo valor gasto
- Saldo dia a dia no Início e no Calendário, com o dia de menor saldo
- Relatórios com categorias empilhadas mês a mês, linha de tendência e mapa de calor dos gastos por dia
- Renda comprometida no Início: quanto das entradas está em contas fixas, parcelas, cartão e à vista
- Parcelamentos com as parcelas dos próximos 12 meses e o mês em que cada valor fica livre
- Orçamentos com a marca de onde o gasto deveria estar no dia e aviso de "acima do ritmo"
- Lançamento por texto: "mercado 120 nubank ontem #casa" preenche valor, cartão, data, categoria, parcelas e marcadores
- Descrição já usada repete a categoria e o pagamento da última vez
- Arrastar para o lado: pagar conta, excluir gasto ou lançar de novo hoje
- Planejamento: copiar os eventos do mês anterior
- Marcadores nos gastos (ex.: #viagem), com filtro em Gastos e bloco em Relatórios (migration 020)
- Fechamento do mês: saldo, contas em aberto, orçamentos, maiores gastos e cofrinhos; aviso no Início na primeira semana
- Quem gastou o quê: total de cada membro no mês no Início
- Comentário no chat sobre um gasto, direto na edição dele
- Cofrinhos com contagem até o prazo e aporte do mês em Contas, com botão Guardar
- Aviso quando uma categoria passa 50% da média dos meses anteriores
- Fatura projetada: quanto a fatura aberta deve fechar no ritmo atual, em Cartões e no aviso de fechamento
- Orçamento: limite diferente só para um mês, por alguns meses ou daí em diante, sem mudar os meses anteriores; "Usar o padrão neste mês"
- Cofrinhos: bandeira com quanto depositar por mês, quinzena ou semana para chegar à meta no prazo
- Cofrinhos: simulação de depósitos (ex.: 50 por semana) com quantos depósitos e em que data chega ao valor, comparando com o prazo; plano salvo aparece na lista e em Contas
- Aviso "Nova versão disponível" ao abrir ou voltar para o app: um toque atualiza
- Contas por recebimento também no Início
- Orçamento por forma de pagamento (ex.: mercado no cartão X ou no Pix): conta só os gastos nela, no cartão pela fatura do mês
- Orçamento que conta como gasto previsto: o que falta do limite entra nas saídas e no saldo do mês e do planejamento
- Por recebimento considera os orçamentos com reserva: o que falta gastar entra no recebimento do vencimento (cartão) ou dos dias restantes (Pix/débito) e diminui a sobra, com bandeira de orçamento nos cartões, na fatura e na lista de Contas
- Orçamento: botão "Desconsiderar a sobra" no mês (também arrastando a reserva em Contas) tira do saldo o que não vai ser gasto; dá para voltar a reservar

## v1.26.10.6 — 2026-10-28
- Conta variável: valor que chegou no mês pode ser salvo sem pagar e já conta nas saídas; os outros meses seguem pela média

## v1.26.10.5 — 2026-10-28
- Logo CFP sai da barra superior; menu lateral com a sigla e o nome completo no topo e o botão Lançamento logo abaixo
- Lançamento com "Repete todo mês": vira conta fixa ou entrada fixa (valor variável, salário do mês anterior e data final opcionais)
- Reajuste de valor de contas e entradas fixas a partir de um mês, também nas variáveis (a média volta a contar dali); contas encerradas ficam escondidas
- Lançamento abre no último tipo usado; segurar o + escolhe Gasto, Parcelado, Entrada ou Conta fixa
- Atalho N no computador para novo lançamento
- Menu recolhido mostra o nome do item ao passar o mouse
- Escolha da cor principal (azul, vermelho, verde, laranja ou roxo) em Configurações, nos temas claro e escuro
- Saldo do mês em verde (positivo) ou vermelho (negativo), entradas em verde e saídas em vermelho, em qualquer cor principal
- Excluir com "Desfazer" por 5 segundos no lugar da confirmação
- Mensagens novas do chat aparecem nas notificações
- Reajuste feito numa única operação no banco e com histórico de valores na edição da conta
- "Repete todo mês" com data de hoje ou anterior já marca o primeiro mês como pago ou recebido
- Lançamento sem internet fica guardado no aparelho e é enviado quando a conexão volta
- "Lançar de novo hoje" na edição de um gasto ou entrada
- "Desfazer" também ao marcar conta paga ou entrada recebida
- Card do saldo compara os gastos com o mês anterior e alterna entre só dinheiro e com benefícios
- Aviso quando uma conta variável vem 30% ou mais acima da média

## v1.26.10.4 — 2026-10-27
- Foto dos membros na carteira e no chat; toque para ver em tela cheia
- Contas por recebimento: quanto de conta cai em cada dia de recebimento (ex.: vale dia 20 e salário dia 7), quanto falta pagar e quanto sobra

## v1.26.10.3 — 2026-10-26
- Categoria padrão Gasolina
- Resumo mensal com entradas e gastos somando os benefícios (VR/VA), sem mudar o saldo em dinheiro
- Segurança da carteira: só o dono troca o código, remove membros e exclui a carteira; código de convite com 8 caracteres e limite de tentativas
- Sair da carteira, remover membro, excluir carteira e gerar novo código de convite
- Tela para definir a nova senha pelo link de "Esqueci minha senha"
- Importação de CSV de outros bancos e OFX, no cartão ou como Pix/Débito, numa única transação
- Avisos com o app fechado (Web Push) para chat e contas vencendo
- Alterações do parceiro em cartões, categorias, benefícios, orçamentos, cofrinhos e exclusões aparecem na hora
- Correção: entrada fixa recebida no mês seguinte aparecia como recebida no mês atual
- Correção: compra parcelada pelo valor total perdia centavos; a última parcela leva a diferença
- Correção: trocar de mês rápido podia mostrar dados do mês anterior
- Correção: parcela excluída continuava contando em Parcelamentos

## v1.26.10.2 — 2026-10-26
- Chat entre os membros da carteira, com aviso de mensagem nova
- Importação da fatura do Nubank (CSV) com categoria sugerida, parcelas e aviso de gasto já lançado
- Voltar do celular fecha o painel aberto (lançamento, edição, foto) em vez de sair da página
- Conta fixa com opção de pagar com o salário do mês anterior ao vencimento
- Conta fixa paga com benefício: desconta do saldo dele e não entra nas saídas do mês

## v1.26.10.1 — 2026-10-26
- Primeira versão do CFP
- Lançamento rápido de gastos, entradas e compras parceladas
- Cartões com fechamento, vencimento, cartão padrão e fatura nas contas do mês
- Compras no crédito do mês por cartão, com a fatura em que cada uma cai
- Opção no cartão para pagar a fatura com o salário do mês anterior ao vencimento
- Contas fixas e entradas fixas (salário) com baixa mensal
- Contas fixas cobradas no cartão: entram na fatura aberta, vencem com ela e são pagas junto
- Contas de valor variável (ex.: luz) com previsão pela média das últimas contas
- Benefícios (VR/VA) descontados sem entrar nas contas do mês
- Cofrinhos com meta, histórico e percentual
- Orçamentos por categoria com bandeiras vermelhas
- Planejamento dos próximos meses, relatórios e resumo mensal
- Registros avulsos (ex.: gastos com o carro) fora das contas do mês
- Notificações, dicas e carteira compartilhada por código de convite
- Tema claro/escuro/automático
- Desktop com menu lateral recolhível e acesso à conta do usuário no topo
- Foto de perfil com visualização e ajuste de enquadramento (zoom e posição)
- Instalável no celular como "Controle Financeiro"
