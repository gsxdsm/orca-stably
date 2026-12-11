# Secrets from 1Password

Your owner keeps the secrets bots may use in one 1Password vault, "Orca agents". Orca's broker holds the only key to it. You never see that key, and you get a value only after your owner approves a card in your Chat (on the computer, or on the phone with Face ID).

## Run a command with a secret

```sh
ORCA secret run --ref "op://Orca agents/npm publish/token" --env NPM_TOKEN \
  --why "publish 1.4 to npm" -- npm publish
```

- `--ref` names the item and field; `--env` the variable the command reads. Repeat both, in pairs, for several.
- `--why` is shown to your owner on the card. Say what you are doing in a few words.
- `--item <n>` names the item you are working on, for the card.
- The command blocks until your owner answers. The value goes only into that command's environment, and Orca replaces it with `<concealed by Orca>` in the command's output.
- If your owner chose "Allow in this chat", the same ref works from this chat without a new card until the grant ends.

## When it isn't approved

Exit code 77 means not approved: denied, expired after 10 minutes with no answer, paused after repeated denials, or locked. Tell your owner in a line what you needed and why. Don't ask again in a loop; repeated denials pause your asks.

## Find the right ref

`ORCA secret refs` lists every `op://` ref in the vault (names only).

## Seeing a value yourself

`ORCA secret reveal --ref … --why …` prints the value. It gets its own red card that tells your owner the value will be in your transcript, and a chat grant never covers it. Use it only when no command can read the value from its environment.

## `op`

If your owner installed Orca's `op` shim, `op run -- <command>` (with `op://` refs in the environment) and `op read <ref>` go through the same cards. Other `op` commands are refused. Set `ORCA_SECRET_WHY` to give the card a reason.

Never write a secret into a file, a message, an item, your memory, or a command's arguments. Orca refuses a request whose command already contains the value.
