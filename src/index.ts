import {
  Client,
  GatewayIntentBits,
  Collection,
  ChatInputCommandInteraction,
  MessageFlags,
} from 'discord.js';
import * as dotenvFlow from 'dotenv-flow';
import { fetchUmaIndex, fetchSkillIndex, fetchCardIndex, fetchSkills } from './api/client';
import { umaCache, skillCache, cardCache, releasedEvoSkillIds } from './cache';
import * as umaCommand from './commands/uma';
import * as umasCommand from './commands/umas';
import * as skillCommand from './commands/skill';
import * as skillsCommand from './commands/skills';
import * as helpCommand from './commands/help';
import * as cmCommand from './commands/cm';
import * as cardCommand from './commands/card';
import * as cardsCommand from './commands/cards';
import * as lohCommand from './commands/loh';
import { logCommand } from './utils/axiom';

dotenvFlow.config();

console.log('API_URL:', process.env.API_URL ? 'set' : 'MISSING');
console.log('DISCORD_TOKEN:', process.env.DISCORD_TOKEN ? 'set' : 'MISSING');

const commands = new Collection<
  string,
  { execute: (interaction: ChatInputCommandInteraction) => Promise<void> }
>();
commands.set(umaCommand.data.name, umaCommand);
commands.set(umasCommand.data.name, umasCommand);
commands.set(skillCommand.data.name, skillCommand);
commands.set(skillsCommand.data.name, skillsCommand);
commands.set(helpCommand.data.name, helpCommand);
commands.set(cmCommand.data.name, cmCommand);
commands.set(cardCommand.data.name, cardCommand);
commands.set(cardsCommand.data.name, cardsCommand);
commands.set(lohCommand.data.name, lohCommand);

const client = new Client({
  intents: [GatewayIntentBits.Guilds],
});

async function populateCache() {
  const [umas, skills, cards, releasedEvos] = await Promise.all([
    fetchUmaIndex(),
    fetchSkillIndex(),
    fetchCardIndex(),
    fetchSkills({ rarity: 'evolution' }),
  ]);

  umas.forEach((uma) => umaCache.set(uma.id, uma));
  skills.forEach((skill) => skillCache.set(skill.id, skill));
  cards.forEach((card) => cardCache.set(card.support_id, card));
  releasedEvos.forEach((skill) => releasedEvoSkillIds.add(skill.id));

  console.log(
    `Cached ${umaCache.size} umas, ${skillCache.size} skills, ${cardCache.size} cards, ${releasedEvoSkillIds.size} released evolved skills`,
  );
}

client.once('clientReady', async () => {
  console.log(`Logged in as ${client.user?.tag}`);
  await populateCache();
});

client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  const command = commands.get(interaction.commandName);
  if (!command) return;

  const start = Date.now();
  let success = true;

  try {
    await command.execute(interaction);
  } catch (error) {
    success = false;
    console.error(error);
    if (interaction.deferred) {
      await interaction.editReply({ content: 'Something went wrong.' });
    } else {
      await interaction.reply({ content: 'Something went wrong.', flags: MessageFlags.Ephemeral });
    }
  } finally {
    logCommand({
      user_id: interaction.user.id,
      guild_id: interaction.guildId,
      command: interaction.commandName,
      latency_ms: Date.now() - start,
      success,
    }).catch(() => undefined);
  }
});

client.login(process.env.DISCORD_TOKEN);
