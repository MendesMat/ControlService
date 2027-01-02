# Authentication

Signing in, temporary passwords, lockout and sessions. The account data itself (login, e-mail, status) belongs to [users](users.md).

- **Screens:** sign-in and create new password (the mandatory change). They have their own routes and do not open tabs.
- **Decisions:** in the [decisions document](../../decisoes-de-arquitetura.md): 16 (system records), 18 (Identity), 19 (access token), 20 (sessions), 21 (temporary password and the Admin demo account), 22 (lockout and rate limiting).
- **Read with:** [conventions](../conventions.md), [API conventions](../../api/conventions.md).

**Already built.** Every operation of this document. A user registered through `createUser` is created active with a temporary password and the mandatory change (AUTH-02, AUTH-14, issue #11), and the Admin is the demo account, `admin`/`admin123` with no mandatory change, with the messages of this document (AUTH-13 to AUTH-15, AUTH-24, AUTH-25, #63), and it is never locked out (AUTH-36, #97). A password can be reset (AUTH-29, AUTH-31 to AUTH-34, #62), and a sign-in or password change that crosses it leaves no session and never replaces the new temporary password (AUTH-35, #120, #123), except in the short window of the known limitation under [Credentials](#credentials). On screen: the sign-in and the sign-out (AUTH-07, AUTH-13, AUTH-37, AUTH-38, issue #143), the session kept after a reload and renewed when the access token expires (AUTH-17, AUTH-27, AUTH-39), the screen of the mandatory change (AUTH-14, AUTH-40) and one person per browser (AUTH-41), the last three from issue #144, and completed by issue #145.

Access by e-mail (activation links, "Esqueci minha senha") is postponed until the product cycle is closed; the rules that described it are retired below.

## Accounts and temporary passwords

| ID | Rule |
|---|---|
| AUTH-01 | Nobody creates their own account. A new user is always registered by someone with access to the Users screen, who sets a **temporary password** and passes it on outside the system. The temporary password stops being valid as soon as the person signs in (AUTH-14); from then on, nobody knows another person's password. |
| AUTH-02 | A new user is created **active** (`active`), with the temporary password set at registration (USR-35) and a mandatory password change (AUTH-14). |
| AUTH-03 | *Retired: activation links are postponed (decision 21). It set the link as single-use and valid for 72 hours.* |
| AUTH-04 | *Retired: activation links are postponed (decision 21). It described "Reenviar acesso"; AUTH-29 replaces it.* |
| AUTH-05 | *Retired: no e-mail is sent (decision 21). It required saving the user before sending the activation e-mail.* |
| AUTH-06 | *Retired: no e-mail is sent (decision 21). It described what happened when sending failed.* |
| AUTH-29 | Someone with the Manager level on the Users screen can **reset the password** of a user ("Redefinir senha"): they set a new temporary password, the mandatory change comes back (AUTH-14), every session of that person ends, an active lockout is cleared and the count of failed attempts starts again. The user record, its version and its authorship do not change. This is the only way back for someone who forgot the password. It is never available for the Admin (AUTH-15). |
| AUTH-31 | Someone with the Manager level on the Users screen can also reset their own password, with the same effects: their sessions end, the current one included, and they sign in again with the temporary password and replace it (AUTH-14). The screen warns about it before and then goes to the sign-in screen, with a message that is not an error. |
| AUTH-32 | The password of a deactivated user can be reset. The person stays deactivated, and the temporary password is valid once they are reactivated. |
| AUTH-33 | When more than one refusal applies to a reset, the answer is the first of: invalid temporary password (400), unknown user (404), the Admin (USR-28). |

## Signing in

| ID | Rule |
|---|---|
| AUTH-07 | People sign in with **login and password**. The e-mail is not used to sign in: it is optional, and several people may share it. |
| AUTH-08 | After **5 consecutive failed attempts**, that login is locked for **15 minutes**. The sign-in screen never reveals whether the login or the password was wrong. The **5th** wrong password already answers as locked; while locked, even the right password is refused and those attempts are not counted; a successful sign-in resets the count. The Admin is the exception (AUTH-36). |
| AUTH-09 | A deactivated account cannot sign in, even with the correct password. |
| AUTH-37 | The sign-in screen ignores spaces before and after the login (the password goes exactly as typed, AUTH-16). With a field left blank, it shows the message below that field, takes the person to the first field with an error and calls nothing, so an empty password never counts as an attempt. It has only two fields, so it has no summary at the top (CNV-18). |
| AUTH-26 | Too many sign-in or refresh requests from the same address are refused (429 `locked_out`, with `Retry-After`) with *"Muitas tentativas em pouco tempo. Aguarde alguns instantes e tente de novo."* This is not the lockout of AUTH-08, whose message states the 15 minutes. |

**Known limitation.** A login that does not exist is never locked, so five attempts show whether a login exists. This is Identity's standard behavior, and the per-address rate limit of AUTH-26 makes scanning logins slow.

## Forgot password

There is no "Esqueci minha senha" for now. Someone who forgot the password asks for a reset (AUTH-29).

| ID | Rule |
|---|---|
| AUTH-10 | *Retired: reset links are postponed (decision 21). It sent a reset link, valid for 2 hours, to the e-mail of the login provided.* |
| AUTH-11 | *Retired: reset links are postponed (decision 21). It kept the response identical whether or not the login existed.* |
| AUTH-12 | *Retired: reset links are postponed (decision 21). It cleared an active lockout when a password was created through the link; AUTH-29 does that now.* |

## Mandatory password change

| ID | Rule |
|---|---|
| AUTH-14 | An account with a temporary password, set at registration (AUTH-02) or by a reset (AUTH-29), must replace it right after signing in. The system shows **"Crie uma senha nova"**: *"Por segurança, a senha temporária precisa ser trocada antes de continuar."* Until the password is changed, no other screen or operation is available. |
| AUTH-24 | Changing the password through the change-password operation is only for the account with a mandatory change. For any other account it is refused (403 `forbidden`) with *"Sua senha já foi criada. Para trocá-la, fale com o responsável pelo sistema."* |

## The Admin demo account

| ID | Rule |
|---|---|
| AUTH-13 | While the project is a portfolio, the Admin is the **demo account**: the login `admin` and the password `admin123` are fixed and shown on the sign-in screen, so any visitor can explore the whole system (decision 21). |
| AUTH-15 | The Admin never has a mandatory password change and cannot change its password: AUTH-24 refuses it like any account without a mandatory change, and its password cannot be reset (AUTH-29). |
| AUTH-36 | The Admin is never locked out by failed attempts (AUTH-08): a wrong password is always answered as `invalid_credentials`. The per-address limit (AUTH-26) still applies. |

## Signing out

| ID | Rule |
|---|---|
| AUTH-38 | With changes not saved in any tab, **Sair** asks before calling the API (NAV-07); with "Continuar aqui" nothing happens, and if signing out fails after "Sair sem salvar", the forms stay as they were. While a form is being saved, **Sair** does not answer (NAV-19). **Sair** ends the session on the server and shows the sign-in screen with *"Você saiu do sistema."*. A 401 answer has the same result, since there is no session left to end. Signing out with **Sair** takes the page address to `#/` (NAV-13). On any other failure the person stays signed in and sees why: the system never says that someone left while the session may still be open. With an expired access token, **Sair** first renews it, so that the session really ends on the server; a 401 on that renewal has the same result as signing out (AUTH-17). If the renewal brings another person, which AUTH-41 leaves possible only in the instant before the other tabs hear of the new sign-in, **Sair** is not repeated and only leaves the screen: the other person stays signed in. The session of who left remains on the server until it expires, in at most 6 hours, with no way to use it, since its cookie was replaced. |

## Passwords

| ID | Rule |
|---|---|
| AUTH-16 | A password has at least **8 characters**, with no requirement for symbols or digits: long passwords are safer and easier to remember than short complicated ones. The person creating their own password types it twice to confirm. Passwords are never trimmed: spaces are part of the password. The same minimum applies to a temporary password. |
| AUTH-25 | The new password must be different from the temporary one: *"A nova senha precisa ser diferente da senha temporária."* (field `password`) |
| AUTH-40 | The screen "Crie uma senha nova" replaces every other screen while the change is mandatory, and keeps **Sair**. Only the server checks the password rules. Its messages appear below the fields, and the person is taken to the first field with an error; with only two fields, there is no summary at the top (CNV-18). Typing in "Senha nova" removes the messages of both fields; typing in "Digite a senha de novo" removes only its own. While the password is being saved or the person is signing out, both buttons are blocked, so that a password change never leaves a new session open after **Sair** (AUTH-38). When the change is refused because the password was already replaced, in another tab for example (AUTH-24), the person enters the system and reads the message of that refusal, since what was typed was not saved. |

## Sessions

| ID | Rule |
|---|---|
| AUTH-17 | A session ends after **6 hours without any action**. In the back-end: a 15-minute access token kept only in the page's memory, and a refresh token in an `HttpOnly` cookie, valid for 6 hours from the last refresh and rotated on each use (decisions 19 and 20). The front-end refreshes only when it needs to make a request: when the page opens, and when a request is answered `session_expired`, which it then repeats once. It never refreshes on a timer or by the clock, and it makes one refresh at a time, across the tabs of the browser too. A sign-in waits for the refresh in progress, in this tab or in another, before it is sent, so the cookie of who signs in is the one written last. The cookie is one per browser, so a refresh can bring the session of someone who signed in later: the answers of sign-in, refresh and change-password say whose session it is (`userId`), and the request is never repeated with the session of another person, which is treated as the end of the session (AUTH-27, AUTH-38). The tabs of the previous person normally leave before that happens (AUTH-41); this check is the second barrier. The sign-in screen does not change the page address, so the screen of the address opens after signing in (NAV-13). |
| AUTH-41 | Only **one person stays signed in per browser**: the person whose session reached the browser last. Every session that arrives (sign-in, refresh and change-password) is announced to the other tabs, which tell it apart by the `userId`: a tab with another person's session forgets its token and shows the sign-in screen with *"Outra pessoa entrou no sistema neste navegador. Entre de novo para continuar."*. A tab of the same person, or with nobody signed in, does not change. Once a page leaves a session, nothing it asked for before counts anymore, even when the same person signs in again: an answer that arrives later, a success or a refusal, is discarded, and the request is not repeated. So it takes nobody out. That includes a refresh that succeeds after the page left the session: its token is not kept and the other tabs are not told of it, and since the next sign-in waits for it (AUTH-17), its cookie does not outlive that sign-in. The tabs talk through the browser's `BroadcastChannel`, and only the `userId` is sent: never the token, the login or the name. |
| AUTH-39 | While the page checks, on opening, whether there is a session, it shows the title "Control Service" and *"Carregando…"*. With a session, the person goes in. Without one (`session_expired`), the sign-in screen appears with no notice, since the page cannot know whether there was one. With a deactivated account or any other failure, the sign-in screen shows the message. |
| AUTH-18 | The server checks on **every request** that the account is still active. A deactivated person is rejected on their next request, even with a valid access token. Refresh is anonymous (it carries only the cookie), so it makes the same check itself: a non-active account is refused with `account_inactive` and its session is removed. |
| AUTH-27 | The server's `message` for 401 `session_expired`, `password_change_required` and `account_inactive` (during a session) is, respectively, the "Session ended" message, the AUTH-14 text and the "Deactivated account" message. A missing, invalid or expired access token is answered as `session_expired`. |
| AUTH-30 | When more than one refusal applies to a request, the server answers the most definitive first: `account_inactive` (AUTH-18), then `password_change_required` (AUTH-14), then `forbidden` (PERM-26). A deactivated account therefore never hears about the password change, and someone who must still replace the password never hears about their level. A user that no longer exists is answered as `session_expired`. An unreadable body is refused before these checks (API-18). |

When a session ends, the sign-in screen appears **over** the system without closing the tabs. If the same person signs in again, everything is where it was, including unsaved forms.

**Known limitations of one person per browser** (AUTH-41), accepted:

- What the person who leaves was typing is lost.
- Their session remains on the server until it expires, in at most 6 hours. It cannot be used after the access token expires, since the cookie was replaced.
- A few milliseconds remain between the other person's sign-in and the arrival of the warning.
- If someone signs in at the very moment the other person clicks **Sair**, with a valid or an expired access token, who signed in may have to sign in again.
- The mandatory change of password (AUTH-14) does not wait for the others as the sign-in and the refresh do. If someone else signs in on the same browser while its answer is on the way, the cookie of who changed the password can be written last. It only happens on a first access or after a reset, with two people on one browser at the same instant.

**Known limitation.** The tabs are not kept yet: until [issue 153](https://github.com/MendesMat/ControlService/issues/153), the sign-in screen replaces the system and only the screen in the address opens again, although the "Session ended" message already says that the tabs stay open.

## Credentials

| ID | Rule |
|---|---|
| AUTH-19 | Passwords and the lockout counter are **not part of the user record**. They are stored separately, only hashed, and never returned by any operation. |
| AUTH-20 | Passwords travel only in the request body and the refresh token only in its cookie: never in the URL, and neither is ever written to logs. |
| AUTH-21 | Deactivating a user ends every session of that person. After that, a refresh finds no session and is answered as `session_expired`; a request with an access token still valid is answered as `account_inactive` (AUTH-18). |
| AUTH-35 | A sign-in or a password change that was in progress when the password was replaced or reset leaves no session open. The sign-in is refused as `invalid_credentials`, and the password change as `session_expired`. A password change crossed by a reset never replaces the temporary password that the reset set. |
| AUTH-34 | Changing the password requires a session that still exists: with an access token of a session that ended, it is refused as `session_expired`. Other operations accept that token until it expires, at most 15 minutes. |
| AUTH-22 | Every duration and limit in this document is an initial value, adjustable in the server configuration. |
| AUTH-23 | *Retired: activation links are postponed (decision 21). It refused activating a user who was not pending, as an invalid link.* |
| AUTH-28 | Messages that state a duration or a limit show the configured value (AUTH-22): with the defaults, the texts below are exact; with 30 minutes of lockout, the message says "Aguarde 30 minutos". The exception is the hint of the new password field, where the "8" is fixed: the person reads the rule before typing, and no operation exists only to deliver it. |

**Known limitation.** A reset ends the sessions before and after it saves the temporary password, and a short window remains between the two: a sign-in with the old password after the first end and before the save, followed by a password change from that session before the second end, still replaces the temporary password. The risk is accepted: closing it would need a transaction with a lock on the credential.

## Messages

Verbatim, in Portuguese.

| Situation | Message |
|---|---|
| Below the sign-in title | Use o seu login e a sua senha. |
| Demo notice (AUTH-13) | **Ambiente de demonstração.** Entre com o login `admin` e a senha `admin123`. Qualquer visitante usa esta conta: não cadastre dados reais. |
| Login left blank (AUTH-37) | Informe o login. |
| Password left blank (AUTH-37) | Informe a senha. |
| User created | Cadastro de *{nome}* criado. Passe a senha temporária para a pessoa: ela vai criar a própria senha ao entrar. |
| Temporary password left blank | Informe a senha temporária. |
| Password reset (AUTH-29) | Senha temporária de *{nome}* definida. A pessoa vai criar a própria senha ao entrar. |
| Sign-in screen after resetting one's own password (AUTH-31) | Senha temporária definida. Entre com ela para criar a sua senha nova. |
| Wrong login or password | Login ou senha incorretos. |
| Locked out | Muitas tentativas sem sucesso. Aguarde 15 minutos e tente de novo. |
| Too many requests (rate limit) | Muitas tentativas em pouco tempo. Aguarde alguns instantes e tente de novo. |
| Deactivated account (correct password) | Este acesso está desativado. Fale com o responsável pelo sistema. |
| Password too short | A senha precisa ter pelo menos 8 caracteres. |
| Passwords differ | As duas senhas não são iguais. Digite de novo. |
| New password equal to the temporary one | A nova senha precisa ser diferente da senha temporária. |
| Change password without a mandatory change | Sua senha já foi criada. Para trocá-la, fale com o responsável pelo sistema. |
| Temporary password must be changed (`password_change_required`) | Por segurança, a senha temporária precisa ser trocada antes de continuar. |
| Temporary password replaced | Senha criada. Tudo pronto para começar. |
| Checking the session (AUTH-39) | Carregando… |
| New password field | Senha nova |
| Hint of the new password field | Pelo menos 8 caracteres. Uma frase curta é fácil de lembrar e difícil de adivinhar. |
| Confirmation field | Digite a senha de novo |
| Button of the new password screen | Salvar senha e continuar |
| Session ended | Sua sessão terminou. Entre de novo para continuar. Suas abas continuam abertas. |
| Someone else signed in on this browser (AUTH-41) | Outra pessoa entrou no sistema neste navegador. Entre de novo para continuar. |
| Signed out with the Sair button | Você saiu do sistema. |
| Sign out with unsaved changes | **Sair com alterações não salvas?** Algumas abas têm alterações que ainda não foram salvas. Se você sair agora, elas serão perdidas. |
| Buttons of that question | Continuar aqui / Sair sem salvar |

## Operations

| Front-end method | Route | Who | Notes |
|---|---|---|---|
| `signIn(login, password)` | `POST /api/v1/auth/sign-in` | Anyone | 200 `{ userId, accessToken, expiresIn, mustChangePassword }`; sets the refresh cookie. `userId` is the person of the session (AUTH-17). `expiresIn` is in **seconds** (900), not a timestamp, so a wrong clock on the person's computer does not break the refresh decision |
| `renewSession()` | `POST /api/v1/auth/refresh` | Anyone | Uses the refresh cookie; called when the page opens. Same 200 body as sign-in and a rotated cookie; without a valid session, 401 `session_expired` |
| `signOut()` | `POST /api/v1/auth/sign-out` | Signed in | 204. Ends the session named by the `sid` claim of the access token (the cookie is scoped to the refresh route and never arrives here) and expires the cookie; the person's other sessions stay open |
| `changePassword(password, confirmation)` | `POST /api/v1/auth/change-password` | Signed in | Only for the account with a mandatory change (AUTH-24), from a session that still exists (AUTH-34). Same 200 body as sign-in; ends every session of the person and starts a new one |
| `me()` | `GET /api/v1/me` | Signed in | `{ id, displayName, login, levels }`, where `levels` is `[{ "screen": "<key>", "level": "<wire value>" }]` with **every** screen of the catalog, in catalog order, including `negado` (same shape as a profile's `levels`) |

Resetting someone's password (AUTH-29) is an operation of the [users](users.md#operations) feature.

Sign-in and refresh are rate limited (decision 22, AUTH-26). Until the temporary password is replaced, every operation except `me`, sign-out and change-password answers 401 `password_change_required` (AUTH-14).

## Errors

| Status | `code` | When |
|---|---|---|
| 401 | `invalid_credentials` | Wrong login or password; password replaced or reset during the sign-in (AUTH-35) |
| 403 | `account_inactive` | **At sign-in**: correct password, deactivated account |
| 401 | `account_inactive` | **During a session**, including at refresh: the account was deactivated (AUTH-18) |
| 401 | `password_change_required` | The temporary password was not changed yet (AUTH-14) |
| 401 | `session_expired` | The session ended, including when changing the password (AUTH-34); password reset during the change (AUTH-35) |
| 403 | `forbidden` | Change password on an account without a mandatory change (AUTH-24); operation above the person's level (PERM-26) |
| 429 | `locked_out` | Lockout (AUTH-08) or rate limit (AUTH-26), with `Retry-After` and `details.retryAfterSeconds` (the seconds left, rounded up) |
| 400 | `validation_failed` | Password rules; fields `password` and `passwordConfirmation` |

The error format and what the front-end does with each code are in the [API conventions](../../api/conventions.md#errors).
