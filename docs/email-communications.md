# Email and communications classification (Task 14)

Technical inventory only. Marketing campaigns are **not** implemented.

| Message | Channel | Class | Notes |
| --- | --- | --- | --- |
| Email confirmation | Supabase Auth hosted template | Transactional | Required for account activation when confirmations are enabled |
| Password reset | Supabase Auth hosted template | Security | Triggered by forgot-password; generic success UX |
| Security / MFA related | In-app only today | Security | No separate security email templates in-repo |
| Chapter notifications | Not implemented | — | UI stub only; must not be confused with marketing |
| Marketing / newsletters | Not implemented | Promotional | Must require an explicit separate opt-in before any send |
| Copyright / privacy replies | Operator mailbox | Transactional / support | Manual; uses public contact env vars |

## Rules

- Do not opt users into marketing by default.
- Notification preferences (when built) must not disable critical security emails.
- Document unsubscribe handling before any promotional email is enabled.
- Templates live in the Supabase dashboard / custom SMTP — not in this repository.
