using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Gestio.Api.Infrastructure.Data.Migrations
{
    /// <inheritdoc />
    public partial class NotificacionesDeduplicacionYAntelacion : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "DiasAntelacionNotificaciones",
                table: "usuarios",
                type: "integer",
                nullable: false,
                defaultValue: 7);

            migrationBuilder.AddColumn<string>(
                name: "ClaveDeduplicacion",
                table: "Notificaciones",
                type: "character varying(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Notificaciones_ClaveDeduplicacion",
                table: "Notificaciones",
                column: "ClaveDeduplicacion",
                unique: true,
                filter: "\"ClaveDeduplicacion\" IS NOT NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Notificaciones_ClaveDeduplicacion",
                table: "Notificaciones");

            migrationBuilder.DropColumn(
                name: "DiasAntelacionNotificaciones",
                table: "usuarios");

            migrationBuilder.DropColumn(
                name: "ClaveDeduplicacion",
                table: "Notificaciones");
        }
    }
}
