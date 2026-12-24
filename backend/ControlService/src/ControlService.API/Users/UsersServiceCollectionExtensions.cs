using ControlService.API.Common;
using ControlService.Application.Common;
using ControlService.Application.Users;
using ControlService.Application.Users.CreateUser;
using ControlService.Application.Users.DeactivateUser;
using ControlService.Application.Users.GetUser;
using ControlService.Application.Users.ListUsers;
using ControlService.Application.Users.ReactivateUser;
using ControlService.Application.Users.ResetUserPassword;
using ControlService.Application.Users.SuggestLogin;
using ControlService.Application.Users.UpdateUser;

namespace ControlService.API.Users;

public static class UsersServiceCollectionExtensions
{
    public static IServiceCollection AddUsersFeature(this IServiceCollection services)
    {
        services.AddScoped<IQueryHandler<GetUserQuery, UserResponse>, GetUserHandler>();
        services.AddScoped<IQueryHandler<ListUsersQuery, ListUsersResponse>, ListUsersHandler>();
        services.AddScoped<IQueryHandler<SuggestLoginQuery, SuggestLoginResponse>, SuggestLoginHandler>();

        services.AddValidatedCommandHandler<CreateUserCommand, UserResponse, CreateUserHandler, CreateUserValidator>();
        services.AddValidatedCommandHandler<UpdateUserCommand, UserResponse, UpdateUserHandler, UpdateUserValidator>();
        services.AddScoped<ICommandHandler<DeactivateUserCommand, UserResponse>, DeactivateUserHandler>();
        services.AddScoped<ICommandHandler<ReactivateUserCommand, UserResponse>, ReactivateUserHandler>();
        services.AddValidatedCommandHandler<ResetUserPasswordCommand, Unit, ResetUserPasswordHandler, ResetUserPasswordValidator>();

        return services;
    }
}
