# Control Service: back-end

API em C# com .NET 10, organizada em Clean Architecture com Minimal APIs (as decisões estão em [`docs/decisoes-de-arquitetura.md`](../../docs/decisoes-de-arquitetura.md)). As regras de negócio estão em [`docs/`](../../docs/README.md).

## Como rodar

Pré-requisitos: .NET SDK 10, Node.js 24 e Docker Desktop aberto.

**Uma vez por máquina**, marque o certificado de desenvolvimento do .NET como confiável, para o navegador aceitar o `https://localhost`. O Windows pede confirmação:

```bash
dotnet dev-certs https --trust
```

Depois, para subir o sistema:

```bash
dotnet run --project src/ControlService.AppHost
```

Na primeira vez, o build baixa o programa de linha de comando do Aspire (cerca de 180 MB) e demora mais. O Aspire sobe o PostgreSQL, a API e o front-end (a pasta [`frontend/`](../../frontend/), cujos pacotes ele instala antes). O console mostra o link de login do **painel do Aspire** (`https://localhost:17150/login?t=...`), com os endereços, logs e situação de cada parte. No Visual Studio, basta escolher `ControlService.AppHost` como projeto de inicialização e apertar F5.

| O quê | Endereço |
|---|---|
| Painel do Aspire | `https://localhost:17150` (use o link com `?t=` que aparece no console) |
| Front-end | `http://localhost:5173` |
| API | `https://localhost:7243` |
| Documentação interativa da API (Scalar) | `https://localhost:7243/scalar` |

Sem o certificado confiável, o navegador mostra um aviso de segurança. Nesse caso, use o perfil `http` (`--launch-profile http`), com o painel em `http://localhost:15150`.

Para rodar os testes, além do Docker aberto, são precisos o Google Chrome instalado e os pacotes do front-end (`npm ci`, na pasta `frontend/`), usados pelos testes de navegador:

```bash
dotnet test --solution ControlService.slnx
```

Para formatar, compilar e testar de uma vez, vendo só os problemas e o resumo (é o que os agentes usam):

```powershell
./check.ps1
```

## Docker: o que é cada coisa

Tudo o que o projeto cria no Docker começa com **`controlservice-`**, para ser fácil de achar no Docker Desktop.

| Nome | Tipo | Para que serve | Quem cria |
|---|---|---|---|
| `controlservice-postgres` | Container | Banco de dados PostgreSQL | Aspire, ao rodar o AppHost |
| `controlservice-postgres-data` | Volume | Os arquivos do banco. É aqui que os dados ficam guardados. | Aspire, ao rodar o AppHost |
| `controlservice-api:dev` | Imagem | A API e o front-end empacotados para rodar em container (usada na publicação) | Você, com `docker build` (abaixo) |
| `controlservice-tests-postgres-<código>` | Container | Banco temporário dos testes de integração, com os dados só na memória | Os testes, que o apagam ao terminar |

As imagens `postgres` (o banco do sistema e dos testes) e `testcontainers/ryuk` (apaga os containers de teste) mantêm o nome dado por quem as publica, porque é por ele que o Docker as encontra e baixa.

**O que não tem uso não fica no Docker Desktop.** Depois de testar a imagem `controlservice-api:dev`, apague-a com `docker image rm controlservice-api:dev`: o `docker build` abaixo a cria de novo. Se um teste for interrompido e o container dele sobrar, pode apagá-lo.

**Por que o container continua ligado depois que paro o sistema?** Ele é *persistente*: o Aspire reaproveita o mesmo container no próximo início, o que deixa a subida mais rápida e evita conflito de nomes. Ao terminar o dia, pare-o no Docker Desktop (botão ■). Da próxima vez, o Aspire o liga de novo sozinho.

**Container × volume.** O container é o "programa" do banco e pode ser apagado e recriado sem perder nada. O volume é o "HD" com os dados. **Apagar o volume `controlservice-postgres-data` apaga todos os dados do banco.** Faça isso só quando quiser começar do zero.

**A senha do banco** é gerada pelo Aspire na primeira execução e guardada nos *user secrets* do AppHost, fora do repositório.

### Gerar e testar a imagem da API

Rode na **raiz do repositório**, porque a imagem inclui o back-end e o front-end:

```powershell
docker build -f backend/ControlService/src/ControlService.API/Dockerfile -t controlservice-api:dev .
```

```powershell
docker run --rm --name controlservice-api -p 127.0.0.1:8080:8080 -e Admin__Email=admin@example.com -e "Auth__SigningKey=$([guid]::NewGuid().ToString('N'))$([guid]::NewGuid().ToString('N'))" controlservice-api:dev
```

Depois abra `http://localhost:8080`. O comando é para PowerShell e passa as duas configurações que a API exige para iniciar: o e-mail do Admin e a chave que assina os tokens, gerada na hora. Ele não liga a um banco de dados: serve para conferir que a imagem inicia e entrega as páginas, e as operações de `/api` que usam o banco falham. Para o sistema completo, rode o AppHost. Publique sempre as portas em `127.0.0.1` (como acima): assim o container só é acessível do seu computador, e o `localhost` funciona. Nesta máquina, publicar sem o `127.0.0.1` faz `localhost` travar, por causa do encaminhamento IPv6 do Docker Desktop.

## Projetos e o que cada um pode enxergar

```
Domain  ◄──  Application  ◄──  Infrastructure
                  ▲                  ▲
                  └──────  API  ─────┘  (Infrastructure só para registrar serviços no Program.cs)
```

| Projeto | O que vai aqui | Pode referenciar |
|---|---|---|
| `ControlService.Domain` | Entidades, objetos de valor e regras de negócio. Nada de EF Core ou ASP.NET. | Nada |
| `ControlService.Application` | Casos de uso (comandos e consultas), validação e as **interfaces** de que eles precisam (repositórios, credenciais, usuário atual). | Domain |
| `ControlService.Infrastructure` | As **implementações** dessas interfaces: EF Core, Identity. | Application, Domain |
| `ControlService.API` | Endpoints HTTP, autenticação, autorização e o `Program.cs`, que liga tudo. | Application, Infrastructure |
| `ControlService.AppHost` / `ServiceDefaults` | Ambiente local com Aspire e telemetria. | API |

Os testes em `tests/ControlService.ArchitectureTests` falham se alguma dessas regras for quebrada.

## Pastas por funcionalidade

Dentro de cada projeto, o código fica numa pasta com o nome da funcionalidade, e não do tipo técnico. Exemplo para Usuários:

```
Domain/Users/                 User.cs, Login.cs, Cpf.cs, UserStatus.cs
Application/Users/            CreateUser/ (comando, handler, validador), ListUsers/ …
Infrastructure/Persistence/   Configurations/UserConfiguration.cs
API/Users/                    UsersEndpoints.cs  →  api.MapUserEndpoints()
```

Pastas previstas para a primeira etapa: `Access` (níveis, chaves das telas, acesso efetivo), `Users`, `PermissionProfiles`, `Auth` e `Screens`.

## Configurações comuns

- `Directory.Build.props`: .NET 10, nullable, avisos tratados como erros e analisadores (decisão 29 em [`docs/decisoes-de-arquitetura.md`](../../docs/decisoes-de-arquitetura.md)).
- `Directory.Packages.props`: **todas as versões dos pacotes do .NET ficam aqui** (as do front-end ficam em [`frontend/package.json`](../../frontend/package.json)). No `.csproj`, use `<PackageReference Include="Nome" />` sem versão.
- `tests/Directory.Build.props`: xUnit v3 e Shouldly para todos os projetos de teste.

## Ordem de implementação

1. Domínio puro (objetos de valor, perfis, usuário, acesso efetivo) com testes.
2. Persistência (EF Core, PostgreSQL, autoria, versão, seed dos registros do sistema).
3. Autenticação (Identity, JWT, token de renovação).
4. Autorização por tela.
5. Perfis de permissão.
6. Usuários, com senha temporária e troca obrigatória.

As rotas de cada funcionalidade estão na seção *Operations* do documento dela, em [docs/product/features](../../docs/product/features/), e o que vale para todas as rotas está em [docs/api/conventions.md](../../docs/api/conventions.md).
