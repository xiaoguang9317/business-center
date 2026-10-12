// Package migrations embeds the SQL schema migrations.
//
// Files are applied once each, in name order, at startup. Name new files
// with the next number and the module they belong to, e.g.
// 003_crm_customers.sql. Never edit a migration that has shipped — add a new one.
package migrations

import "embed"

//go:embed *.sql
var FS embed.FS
