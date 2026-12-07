using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ControlService.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class AddUserFullNameNormalized : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<string>(
            name: "full_name_normalized",
            table: "users",
            type: "text",
            nullable: false,
            defaultValue: "");

        // The rows that already exist get the same value the domain gives a new one (TextNormalization):
        // trimmed, without the accents of Portuguese, in lowercase. Only development databases exist, so a
        // plain SQL step is enough instead of code that would stay in the system for good.
        migrationBuilder.Sql(
            """
            UPDATE users
            SET full_name_normalized = lower(translate(
                trim(full_name),
                'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
                'aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN'));
            """);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn(
            name: "full_name_normalized",
            table: "users");
    }
}
