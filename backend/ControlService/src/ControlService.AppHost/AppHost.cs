// Docker naming convention for this project: controlservice-<service> for containers,
// controlservice-<service>-data for volumes, so they are easy to tell apart in Docker Desktop.
const string NamePrefix = "controlservice";

var builder = DistributedApplication.CreateBuilder(args);

// A persistent container keeps running after the AppHost stops and is reused on the next start,
// which a fixed container name requires. Stop it in Docker Desktop when you are done for the day.
// The database files live in the named volume, so they survive even if the container is removed.
var postgres = builder.AddPostgres("postgres")
    .WithContainerName($"{NamePrefix}-postgres")
    .WithLifetime(ContainerLifetime.Persistent)
    .WithDataVolume($"{NamePrefix}-postgres-data");

var database = postgres.AddDatabase("controlservice");

var api = builder.AddDotnetProject("api", "../ControlService.API/ControlService.API.csproj", options => options.LaunchProfileName = "https")
    .WithReference(database)
    .WaitFor(database);

// Without the Aspire proxy, Vite itself listens on its fixed port, the address the docs point to.
builder.AddViteApp("frontend", "../../../../frontend")
    .WithEndpoint("http", endpoint =>
    {
        endpoint.Port = 5173;
        endpoint.IsProxied = false;
    })
    .WaitFor(api);

builder.Build().Run();
