import { describe, it, expect, vi } from 'vitest';
import { Collection, ChatInputCommandInteraction } from 'discord.js';
import {
  execute,
  buildDetailsEmbed,
  buildSkillsEmbed,
  buildPageRow,
  buildEvolvedSkillsEmbed,
  releasedEvolvedSkills,
} from '../../commands/uma';
import { UmaIndex, UmaDetail } from '../../types';
import { Fetcher } from '../../api/client';
import type { APIButtonComponentWithCustomId } from 'discord.js';

const mockUmaDetail: UmaDetail = {
  id: 100101,
  name: 'Special Week',
  subtitle: 'a promising newcomer',
  apt_turf: 'A',
  apt_dirt: 'G',
  apt_short: 'G',
  apt_mile: 'A',
  apt_medium: 'A',
  apt_long: 'B',
  apt_front: 'A',
  apt_pace: 'B',
  apt_late: 'C',
  apt_end: 'G',
  growth_speed: 10,
  growth_stamina: 20,
  growth_power: 15,
  growth_guts: 5,
  growth_wit: 10,
  release_date: '2025-06-26',
  is_predicted_date: false,
  skills: [
    {
      id: 1,
      name: 'Unique Skill',
      category: 'speed',
      rarity: 'unique',
      sp_cost: 100,
      acquisition: 'Unique',
      evolved_from: null,
    },
    {
      id: 2,
      name: 'Unique Skill 2',
      category: 'speed',
      rarity: 'unique',
      sp_cost: 80,
      acquisition: 'Unique',
      evolved_from: null,
    },
    {
      id: 3,
      name: 'Innate Skill',
      category: 'speed',
      rarity: 'normal',
      sp_cost: 50,
      acquisition: 'Innate',
      evolved_from: null,
    },
    {
      id: 4,
      name: 'Event Skill',
      category: 'speed',
      rarity: 'normal',
      sp_cost: 50,
      acquisition: 'Event',
      evolved_from: null,
    },
  ],
};

function makeCache(entries: UmaIndex[]): Collection<number, UmaIndex> {
  const cache = new Collection<number, UmaIndex>();
  entries.forEach((e) => cache.set(e.id, e));
  return cache;
}

function makeFetcher(detail: UmaDetail): Fetcher {
  return vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: () => Promise.resolve(detail),
  } as Response);
}

function makeSelectInteraction() {
  return {
    customId: 'uma_select',
    user: { id: 'user-123' },
    values: ['100101'],
    deferUpdate: vi.fn().mockResolvedValue(undefined),
  };
}

function makeFakeMessage() {
  const handlers: Record<string, (...args: unknown[]) => Promise<void>> = {};
  const fakeCollector = {
    on: vi.fn((event: string, handler: (...args: unknown[]) => Promise<void>) => {
      handlers[event] = handler;
    }),
  };
  const fakeMessage = {
    createMessageComponentCollector: vi.fn().mockReturnValue(fakeCollector),
    awaitMessageComponent: vi.fn(),
    edit: vi.fn().mockResolvedValue(undefined),
  };
  return { fakeMessage, fakeCollector, handlers };
}

function makeInteraction(name: string) {
  const { fakeMessage: selectReplyMessage } = makeFakeMessage();
  const { fakeMessage: singleMatchMessage, fakeCollector, handlers } = makeFakeMessage();

  const followUpMessage = {
    createMessageComponentCollector: vi.fn().mockReturnValue(fakeCollector),
    edit: vi.fn().mockResolvedValue(undefined),
  };

  const interaction = {
    options: { getString: vi.fn().mockReturnValue(name) },
    reply: vi.fn().mockResolvedValue({ resource: { message: selectReplyMessage } }),
    deferReply: vi.fn().mockResolvedValue(undefined),
    editReply: vi.fn().mockResolvedValue(undefined),
    deleteReply: vi.fn().mockResolvedValue(undefined),
    followUp: vi.fn().mockResolvedValue(followUpMessage),
    fetchReply: vi.fn().mockResolvedValue(singleMatchMessage),
    deferred: false,
    user: { id: 'user-123' },
  } as unknown as ChatInputCommandInteraction;

  return {
    interaction,
    selectReplyMessage,
    singleMatchMessage,
    followUpMessage,
    fakeCollector,
    handlers,
  };
}

const cache = makeCache([
  { id: 100101, name: 'Special Week', version: 'default' },
  { id: 100102, name: 'Special Week', version: 'summer' },
  { id: 100201, name: 'Silence Suzuka', version: 'default' },
]);

describe('buildDetailsEmbed', () => {
  it('sets title and URL correctly', () => {
    const embed = buildDetailsEmbed(mockUmaDetail);
    const data = embed.toJSON();
    expect(data.title).toBe('Special Week');
    expect(data.url).toBe('https://gametora.com/umamusume/characters/100101-special-week');
  });

  it('capitalizes the subtitle in description', () => {
    const embed = buildDetailsEmbed(mockUmaDetail);
    expect(embed.toJSON().description).toBe('A promising newcomer\nRelease date: 2025/06/26');
  });

  it('includes growth field', () => {
    const fields = buildDetailsEmbed(mockUmaDetail).toJSON().fields ?? [];
    const growth = fields.find((f) => f.name === 'Growth');
    expect(growth?.value).toBe('Speed: 10% | Stamina: 20% | Power: 15% | Guts: 5% | Wit: 10%');
  });

  it('does not include skill fields', () => {
    const fields = buildDetailsEmbed(mockUmaDetail).toJSON().fields ?? [];
    expect(fields.find((f) => f.name === 'Unique')).toBeUndefined();
    expect(fields.find((f) => f.name === 'Innate')).toBeUndefined();
  });
});

describe('buildSkillsEmbed', () => {
  it('sets title and URL correctly', () => {
    const data = buildSkillsEmbed(mockUmaDetail).toJSON();
    expect(data.title).toBe('Special Week');
    expect(data.url).toBe('https://gametora.com/umamusume/characters/100101-special-week');
  });

  it('groups skills by acquisition in correct order', () => {
    const fields = buildSkillsEmbed(mockUmaDetail).toJSON().fields ?? [];
    const names = fields
      .filter((f) => ['Unique', 'Innate', 'Awakening', 'Event', 'Evolution'].includes(f.name))
      .map((f) => f.name);
    expect(names).toEqual(['Unique', 'Innate', 'Event']);
  });

  it('groups multiple skills under the same acquisition', () => {
    const fields = buildSkillsEmbed(mockUmaDetail).toJSON().fields ?? [];
    const unique = fields.find((f) => f.name === 'Unique');
    expect(unique?.value).toContain('Unique Skill');
    expect(unique?.value).toContain('Unique Skill 2');
  });

  it('omits acquisition groups with no skills', () => {
    const fields = buildSkillsEmbed(mockUmaDetail).toJSON().fields ?? [];
    expect(fields.find((f) => f.name === 'Awakening')).toBeUndefined();
    expect(fields.find((f) => f.name === 'Evolution')).toBeUndefined();
  });
});

describe('buildPageRow', () => {
  it('shows View Skills label when on details page', () => {
    const components = buildPageRow('details').toJSON().components;
    expect((components[0] as APIButtonComponentWithCustomId).label).toBe('View Skills');
  });

  it('shows View Details label when on skills page', () => {
    const components = buildPageRow('skills').toJSON().components;
    expect((components[0] as APIButtonComponentWithCustomId).label).toBe('View Details');
  });
});

describe('execute', () => {
  it('replies ephemerally when no match found', async () => {
    const { interaction } = makeInteraction('nonexistent');
    await execute(interaction, cache, makeFetcher(mockUmaDetail));
    expect(interaction.reply).toHaveBeenCalledWith(
      expect.objectContaining({ content: expect.stringContaining('No umamusume found') }),
    );
  });

  it('defers and edits reply on single match', async () => {
    const { interaction } = makeInteraction('suzuka');
    await execute(interaction, cache, makeFetcher(mockUmaDetail));
    expect(interaction.deferReply).toHaveBeenCalled();
    expect(interaction.editReply).toHaveBeenCalledWith(
      expect.objectContaining({ embeds: expect.any(Array), components: expect.any(Array) }),
    );
  });

  it('shows select menu on multiple matches', async () => {
    const { interaction, selectReplyMessage } = makeInteraction('special');
    selectReplyMessage.awaitMessageComponent.mockResolvedValue(makeSelectInteraction());
    await execute(interaction, cache, makeFetcher(mockUmaDetail));
    expect(interaction.reply).toHaveBeenCalledWith(
      expect.objectContaining({
        content: expect.stringContaining('Multiple umamusume found'),
        components: expect.any(Array),
      }),
    );
  });

  describe('single match toggle collector', () => {
    it('scopes collector to the reply message, not the channel', async () => {
      const { interaction, singleMatchMessage } = makeInteraction('suzuka');
      await execute(interaction, cache, makeFetcher(mockUmaDetail));
      expect(singleMatchMessage.createMessageComponentCollector).toHaveBeenCalled();
    });

    it('ignores toggle interactions from other users', async () => {
      const { interaction, singleMatchMessage } = makeInteraction('suzuka');
      await execute(interaction, cache, makeFetcher(mockUmaDetail));
      const { filter } = singleMatchMessage.createMessageComponentCollector.mock.calls[0][0] as {
        filter: (i: unknown) => boolean;
      };
      expect(filter({ customId: 'uma_toggle', user: { id: 'other-user' } })).toBe(false);
    });

    it('ignores toggle interactions with wrong customId', async () => {
      const { interaction, singleMatchMessage } = makeInteraction('suzuka');
      await execute(interaction, cache, makeFetcher(mockUmaDetail));
      const { filter } = singleMatchMessage.createMessageComponentCollector.mock.calls[0][0] as {
        filter: (i: unknown) => boolean;
      };
      expect(filter({ customId: 'wrong_id', user: { id: 'user-123' } })).toBe(false);
    });

    it('toggles to skills page on button click', async () => {
      const { interaction, handlers } = makeInteraction('suzuka');
      await execute(interaction, cache, makeFetcher(mockUmaDetail));

      const buttonInteraction = {
        customId: 'uma_toggle',
        user: { id: 'user-123' },
        update: vi.fn().mockResolvedValue(undefined),
      };
      await handlers['collect'](buttonInteraction);

      expect(buttonInteraction.update).toHaveBeenCalledWith(
        expect.objectContaining({ embeds: expect.any(Array), components: expect.any(Array) }),
      );
    });

    it('removes components when collector ends', async () => {
      const { interaction, singleMatchMessage, handlers } = makeInteraction('suzuka');
      await execute(interaction, cache, makeFetcher(mockUmaDetail));
      await handlers['end'](undefined);
      expect(singleMatchMessage.edit).toHaveBeenCalledWith({ components: [] });
    });
  });

  describe('select collector', () => {
    it('ignores interactions from other users', async () => {
      const { interaction, selectReplyMessage } = makeInteraction('special');
      selectReplyMessage.awaitMessageComponent.mockResolvedValue(makeSelectInteraction());
      await execute(interaction, cache, makeFetcher(mockUmaDetail));
      const { filter } = selectReplyMessage.awaitMessageComponent.mock.calls[0][0] as {
        filter: (i: unknown) => boolean;
      };
      expect(filter({ customId: 'uma_select', user: { id: 'other-user' } })).toBe(false);
    });

    it('ignores interactions with wrong customId', async () => {
      const { interaction, selectReplyMessage } = makeInteraction('special');
      selectReplyMessage.awaitMessageComponent.mockResolvedValue(makeSelectInteraction());
      await execute(interaction, cache, makeFetcher(mockUmaDetail));
      const { filter } = selectReplyMessage.awaitMessageComponent.mock.calls[0][0] as {
        filter: (i: unknown) => boolean;
      };
      expect(filter({ customId: 'wrong_id', user: { id: 'user-123' } })).toBe(false);
    });

    it('deletes ephemeral reply and follows up publicly on selection', async () => {
      const { interaction, selectReplyMessage } = makeInteraction('special');
      const selectInteraction = makeSelectInteraction();
      selectReplyMessage.awaitMessageComponent.mockResolvedValue(selectInteraction);
      await execute(interaction, cache, makeFetcher(mockUmaDetail));
      expect(selectInteraction.deferUpdate).toHaveBeenCalled();
      expect(interaction.deleteReply).toHaveBeenCalled();
      expect(interaction.followUp).toHaveBeenCalledWith(
        expect.objectContaining({ embeds: expect.any(Array), components: expect.any(Array) }),
      );
    });

    it('edits reply with timeout message when awaitMessageComponent times out', async () => {
      const { interaction, selectReplyMessage } = makeInteraction('special');
      selectReplyMessage.awaitMessageComponent.mockRejectedValue(new Error('Collector timeout'));
      await execute(interaction, cache, makeFetcher(mockUmaDetail));
      expect(interaction.editReply).toHaveBeenCalledWith(
        expect.objectContaining({ content: 'Timed out.', components: [] }),
      );
    });

    it('does not time out when user makes a selection', async () => {
      const { interaction, selectReplyMessage } = makeInteraction('special');
      selectReplyMessage.awaitMessageComponent.mockResolvedValue(makeSelectInteraction());
      await execute(interaction, cache, makeFetcher(mockUmaDetail));
      expect(interaction.editReply).not.toHaveBeenCalledWith(
        expect.objectContaining({ content: 'Timed out.' }),
      );
    });

    it('scopes toggle collector to the follow-up message after selection', async () => {
      const { interaction, selectReplyMessage, followUpMessage } = makeInteraction('special');
      selectReplyMessage.awaitMessageComponent.mockResolvedValue(makeSelectInteraction());
      await execute(interaction, cache, makeFetcher(mockUmaDetail));
      expect(followUpMessage.createMessageComponentCollector).toHaveBeenCalled();
    });

    it('ignores toggle interactions from other users after selection', async () => {
      const { interaction, selectReplyMessage, followUpMessage } = makeInteraction('special');
      selectReplyMessage.awaitMessageComponent.mockResolvedValue(makeSelectInteraction());
      await execute(interaction, cache, makeFetcher(mockUmaDetail));
      const { filter } = followUpMessage.createMessageComponentCollector.mock.calls[0][0] as {
        filter: (i: unknown) => boolean;
      };
      expect(filter({ customId: 'uma_toggle', user: { id: 'other-user' } })).toBe(false);
    });

    it('ignores toggle interactions with wrong customId after selection', async () => {
      const { interaction, selectReplyMessage, followUpMessage } = makeInteraction('special');
      selectReplyMessage.awaitMessageComponent.mockResolvedValue(makeSelectInteraction());
      await execute(interaction, cache, makeFetcher(mockUmaDetail));
      const { filter } = followUpMessage.createMessageComponentCollector.mock.calls[0][0] as {
        filter: (i: unknown) => boolean;
      };
      expect(filter({ customId: 'wrong_id', user: { id: 'user-123' } })).toBe(false);
    });

    it('toggles to skills page after selecting from menu', async () => {
      const { interaction, selectReplyMessage, handlers } = makeInteraction('special');
      selectReplyMessage.awaitMessageComponent.mockResolvedValue(makeSelectInteraction());
      await execute(interaction, cache, makeFetcher(mockUmaDetail));

      const buttonInteraction = {
        customId: 'uma_toggle',
        user: { id: 'user-123' },
        update: vi.fn().mockResolvedValue(undefined),
      };
      await handlers['collect'](buttonInteraction);

      expect(buttonInteraction.update).toHaveBeenCalledWith(
        expect.objectContaining({ embeds: expect.any(Array), components: expect.any(Array) }),
      );
    });

    it('removes components when toggle collector ends after selection', async () => {
      const { interaction, selectReplyMessage, followUpMessage, handlers } =
        makeInteraction('special');
      selectReplyMessage.awaitMessageComponent.mockResolvedValue(makeSelectInteraction());
      await execute(interaction, cache, makeFetcher(mockUmaDetail));
      await handlers['end'](undefined);
      expect(followUpMessage.edit).toHaveBeenCalledWith({ components: [] });
    });
  });
});

// Special Week with two evolved skills: one out on global (id 5), one JP-only for now (id 6).
const evoDetail: UmaDetail = {
  ...mockUmaDetail,
  skills: [
    ...mockUmaDetail.skills,
    {
      id: 5,
      name: 'Evolved Unique',
      category: 'speed',
      rarity: 'evolution',
      sp_cost: 0,
      acquisition: 'evolution',
      evolved_from: 1,
    },
    {
      id: 6,
      name: 'JP Evolved Innate',
      category: 'speed',
      rarity: 'evolution',
      sp_cost: 0,
      acquisition: 'evolution',
      evolved_from: 3,
    },
  ],
};
const released = new Set([5]);

function customIds(row: ReturnType<typeof buildPageRow>): string[] {
  return row.toJSON().components.map((c) => (c as APIButtonComponentWithCustomId).custom_id);
}

describe('evolved skills', () => {
  it('lists only the released evolved skills', () => {
    expect(releasedEvolvedSkills(evoDetail, released).map((s) => s.id)).toEqual([5]);
  });

  it('shows each released evolved skill after the skill it evolves from', () => {
    const fields = buildEvolvedSkillsEmbed(evoDetail, released).toJSON().fields ?? [];
    expect(fields[0].value).toContain('Unique Skill → Evolved Unique');
    expect(fields[0].value).not.toContain('JP Evolved Innate');
  });

  it('keeps evolved skills off the skills page', () => {
    const fields = buildSkillsEmbed(evoDetail).toJSON().fields ?? [];
    expect(fields.map((f) => f.value).join()).not.toContain('Evolved');
  });

  it('offers the evolved skills button only when there are released evolved skills', () => {
    expect(customIds(buildPageRow('details', true))).toEqual(['uma_toggle', 'uma_evolved']);
    expect(customIds(buildPageRow('details', false))).toEqual(['uma_toggle']);
    expect(customIds(buildPageRow('skills', true))).toEqual([
      'uma_toggle',
      'uma_evolved',
      'uma_skill_browse',
    ]);
  });

  it('goes back to details from the evolved page and can browse its skills', () => {
    const row = buildPageRow('evolved', true);
    expect(customIds(row)).toEqual(['uma_toggle', 'uma_skill_browse']);
    expect((row.toJSON().components[0] as APIButtonComponentWithCustomId).label).toBe(
      'View Details',
    );
  });

  it('has no evolved skills button for a uma whose evolved skills are all JP-only', async () => {
    const { interaction } = makeInteraction('suzuka');
    await execute(interaction, cache, makeFetcher(evoDetail), new Set());
    const { components } = vi.mocked(interaction.editReply).mock.calls[0][0] as {
      components: ReturnType<typeof buildPageRow>[];
    };
    expect(customIds(components[0])).toEqual(['uma_toggle']);
  });

  it('opens the evolved page from its button', async () => {
    const { interaction, handlers } = makeInteraction('suzuka');
    await execute(interaction, cache, makeFetcher(evoDetail), released);
    const { components } = vi.mocked(interaction.editReply).mock.calls[0][0] as {
      components: ReturnType<typeof buildPageRow>[];
    };
    expect(customIds(components[0])).toEqual(['uma_toggle', 'uma_evolved']);

    const click = {
      customId: 'uma_evolved',
      user: { id: 'user-123' },
      update: vi.fn().mockResolvedValue(undefined),
    };
    await handlers['collect'](click);
    const update = click.update.mock.calls[0][0];
    expect(update.embeds[0].toJSON().footer.text).toContain('Evolved Skills');
  });

  it('browses only the released evolved skills from the evolved page', async () => {
    const { interaction, handlers } = makeInteraction('suzuka');
    await execute(interaction, cache, makeFetcher(evoDetail), released);
    await handlers['collect']({
      customId: 'uma_evolved',
      user: { id: 'user-123' },
      update: vi.fn().mockResolvedValue(undefined),
    });

    const browse = {
      customId: 'uma_skill_browse',
      user: { id: 'user-123' },
      reply: vi.fn().mockResolvedValue({
        resource: {
          message: { awaitMessageComponent: vi.fn().mockRejectedValue(new Error('timeout')) },
        },
      }),
      editReply: vi.fn().mockResolvedValue(undefined),
    };
    await handlers['collect'](browse);
    const menu = browse.reply.mock.calls[0][0].components[0].toJSON().components[0];
    expect(menu.options.map((o: { label: string }) => o.label)).toEqual(['Evolved Unique']);
    expect(menu.options[0].description).toBe('Evolves from Unique Skill');
  });

  it('browses no evolved skills from the skills page', async () => {
    const { interaction, handlers } = makeInteraction('suzuka');
    await execute(interaction, cache, makeFetcher(evoDetail), released);
    await handlers['collect']({
      customId: 'uma_toggle',
      user: { id: 'user-123' },
      update: vi.fn().mockResolvedValue(undefined),
    });

    const browse = {
      customId: 'uma_skill_browse',
      user: { id: 'user-123' },
      reply: vi.fn().mockResolvedValue({
        resource: {
          message: { awaitMessageComponent: vi.fn().mockRejectedValue(new Error('timeout')) },
        },
      }),
      editReply: vi.fn().mockResolvedValue(undefined),
    };
    await handlers['collect'](browse);
    const menu = browse.reply.mock.calls[0][0].components[0].toJSON().components[0];
    const labels = menu.options.map((o: { label: string }) => o.label);
    expect(labels).not.toContain('Evolved Unique');
    expect(labels).toContain('Unique Skill');
  });
});
