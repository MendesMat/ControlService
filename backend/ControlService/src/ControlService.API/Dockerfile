# Acesse https://aka.ms/customizecontainer para saber como personalizar seu contêiner de depuração e como o Visual Studio usa este Dockerfile para criar suas imagens para uma depuração mais rápida.

# Esta fase é usada durante a execução no VS no modo rápido (Padrão para a configuração de Depuração)
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS base
USER $APP_UID
WORKDIR /app
EXPOSE 8080
EXPOSE 8081


# A imagem é montada a partir da raiz do repositório, para incluir o back-end e o front-end.

# Esta fase compila o front-end
FROM node:24-slim AS frontend
WORKDIR /frontend
# Os pacotes ficam em cache enquanto o package.json não muda
COPY ["frontend/package.json", "frontend/package-lock.json", "./"]
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Esta fase é usada para compilar o projeto de serviço
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
ARG BUILD_CONFIGURATION=Release
WORKDIR /src
# Configurações comuns da solução e os projetos de que a API depende, para o restore ficar em cache
COPY ["backend/ControlService/global.json", "backend/ControlService/Directory.Build.props", "backend/ControlService/Directory.Packages.props", "backend/ControlService/.editorconfig", "./"]
COPY ["backend/ControlService/src/ControlService.API/ControlService.API.csproj", "src/ControlService.API/"]
COPY ["backend/ControlService/src/ControlService.Application/ControlService.Application.csproj", "src/ControlService.Application/"]
COPY ["backend/ControlService/src/ControlService.Domain/ControlService.Domain.csproj", "src/ControlService.Domain/"]
COPY ["backend/ControlService/src/ControlService.Infrastructure/ControlService.Infrastructure.csproj", "src/ControlService.Infrastructure/"]
COPY ["backend/ControlService/src/ControlService.ServiceDefaults/ControlService.ServiceDefaults.csproj", "src/ControlService.ServiceDefaults/"]
RUN dotnet restore "./src/ControlService.API/ControlService.API.csproj"
COPY backend/ControlService/ ./
WORKDIR "/src/src/ControlService.API"
RUN dotnet build "./ControlService.API.csproj" -c $BUILD_CONFIGURATION -o /app/build

# Esta fase é usada para publicar o projeto de serviço a ser copiado para a fase final
FROM build AS publish
ARG BUILD_CONFIGURATION=Release
RUN dotnet publish "./ControlService.API.csproj" -c $BUILD_CONFIGURATION -o /app/publish /p:UseAppHost=false

# Esta fase é usada na produção ou quando executada no VS no modo normal (padrão quando não está usando a configuração de Depuração)
FROM base AS final
LABEL org.opencontainers.image.title="controlservice-api" \
      org.opencontainers.image.description="Control Service ERP - HTTP API"
WORKDIR /app
COPY --from=publish /app/publish .
# A API entrega o que estiver em wwwroot (decisão 36)
COPY --from=frontend /frontend/dist ./wwwroot
ENTRYPOINT ["dotnet", "ControlService.API.dll"]
