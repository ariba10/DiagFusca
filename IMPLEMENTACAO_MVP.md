# Implementação do MVP — Fusca 80

## O que foi implementado

- **Triagem por sintomas** em `front/diagnostico.html`: lista de sintomas comuns, observações seguras, peças relacionadas e níveis de atenção. Os links abrem diretamente a ficha do componente correspondente.
- **Estado por peça** em `front/indexv3.html` e `front/pecas.html`: operacional, precisa verificar ou falha observada. No diagrama, cada clique percorre esses três estados. A opção “Restaurar” volta todos para operacional, sem apagar notas ou estoque.
- **Ficha ampliada** com observações, referências informadas pelo usuário e conexões do diagrama.
- **Inventário e custos** por componente: quantidade, custo unitário, observação de estoque e valor total calculado. O resumo exibe o valor agregado das peças cadastradas; é uma estimativa baseada nos dados digitados, não uma cotação.
- **Histórico e lembretes** em `front/manutencao.html`: quilometragem atual, registros de serviço e lembretes por data e/ou quilometragem. A pessoa define os prazos; o sistema não presume intervalos oficiais. Lembretes podem ser concluídos ou removidos.
- **Persistência**: as páginas compartilham um único modelo de dados em `front/app-store.js`. Sem o servidor, os registros ficam no `localStorage` do navegador. Com o servidor local disponível, as mudanças são persistidas em arquivo e compartilhadas entre páginas. Alterações feitas durante uma indisponibilidade ficam numa fila local e são reenviadas quando a página é reaberta com o servidor disponível.
- **API Java local** em `back/BackServer.java`: serve os arquivos de `front/` e expõe rotas para estado, fichas, quilometragem, serviços e lembretes. O servidor só faz bind em `127.0.0.1`; não foi preparado para publicação na internet.
- **Tema** claro/escuro mantido e indicador visível do modo de armazenamento.

## Estrutura relevante

```text
front/
  indexv3.html       Diagrama, estado visual e resumo das peças
  diagnostico.html   Triagem de sintomas
  pecas.html         Catálogo, ficha e inventário por peça
  manutencao.html    Quilometragem, histórico e lembretes
  parts-data.js      Catálogo, setores, relações e conteúdo da triagem
  app-store.js       Estado compartilhado, armazenamento local e sincronização
  theme.js           Tema visual e compatibilidade com as páginas antigas
back/
  BackServer.java    Servidor HTTP/API local e persistência em arquivo
  data/              Criada ao salvar pelo backend
```

As classes Java anteriores (`GrafoFuscaDetalhado`, `PecaFusca` e `VerificadorFusca1980Extremo`) foram mantidas. Este MVP ainda não usa o grafo Java para gerar a triagem: as relações e recomendações exibidas vêm de `front/parts-data.js`. O novo servidor Java é responsável por servir o front e persistir registros, não por fazer diagnóstico mecânico.

## Executar com persistência Java

Abra o PowerShell na raiz do projeto e execute o validador:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\validar-e-iniciar.ps1
```

O bypass vale somente para esse processo e não altera a política do Windows. O script confere o catálogo (IDs, descrições e referências), arquivos referenciados pelas páginas, compila o Java, verifica as peças do grafo e testa as rotas de fichas, odômetro, serviços e lembretes usando um arquivo temporário isolado. Só depois inicia o servidor com os dados reais e o mantém ligado em `http://127.0.0.1:8080`. Para escolher outra porta:

```powershell
$env:PORT = "8081"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\validar-e-iniciar.ps1
```

Para iniciar manualmente, compile:

```powershell
javac -encoding UTF-8 -d out back\BackServer.java back\GrafoFuscaDetalhado.java back\PecaFusca.java back\VerificadorFusca1980Extremo.java
```

Em seguida, inicie o servidor:

```powershell
java -cp out back.BackServer
```

Abra `http://127.0.0.1:8080`. Para outra porta, defina a variável de ambiente `PORT` antes de iniciar. O arquivo `back\data\fusca-state.properties` será criado ao gravar os primeiros dados pelo backend.

Sem iniciar o servidor, é possível abrir `front\indexv3.html` diretamente ou servir `front/` com um servidor estático; nesse caso, o indicador mostra que os dados ficam apenas neste navegador e a API Java não será usada.

## Limites e segurança

- O diagnóstico é uma triagem educativa, não um laudo. As sugestões evitam instruções de reparo; falhas em freios, direção, combustível ou sinais anormais de calor recomendam parar e procurar assistência.
- O lembrete é definido pelo usuário. Não há calendário do fabricante, notificação do sistema, envio de e-mail nem confirmação automática de que um serviço foi feito.
- Inventário, preço e estado das peças são registros manuais; não são sincronizados com fornecedores nem comprovados por sensores.
- O backend é local, sem autenticação ou gestão de múltiplos usuários. Não o exponha em uma rede pública.
- A aplicação usa um arquivo de propriedades, adequado ao MVP local, não um banco de dados ou solução de concorrência multiusuário.

## Verificação

- No navegador, verificados o ciclo de estados no diagrama e a restauração, a triagem crítica de freios, o salvamento da ficha e o cálculo do estoque, além da gravação de serviço/lembrete e indicação de prazo atingido.
- Conferido que todos os IDs referenciados pelos sintomas e pelas conexões existem no catálogo; as páginas principais recarregaram sem erros de JavaScript. Os dados temporários usados nos testes foram removidos.
- As páginas usam os mesmos dados de peças e estados; a página de fichas também migra estados antigos guardados no `localStorage`.
- Nesta revisão, `javac` compilou as classes Java, o servidor iniciou localmente e as páginas principais responderam com HTTP 200. As rotas de gravação e remoção de serviços/lembretes e a persistência do odômetro passaram por smoke test, com os dados de teste removidos ao final. A automação de navegador não pôde ser repetida porque o Chromium do Playwright não está instalado neste ambiente.
- A demonstração do grafo agora inclui peças desconectadas do ponto inicial na verificação, em vez de declarar sucesso após verificar apenas as peças alcançáveis.
- O script `validar-e-iniciar.ps1` automatiza as verificações de integridade do catálogo, compilação, grafo, arquivos do front e operações principais da API antes de deixar o servidor disponível.
