/**
 * Опросы в чатах: создание, голосование, результаты, закрытие.
 */
import { prisma } from '../lib/prisma.js';
import { createAuditLog } from '../services/auditLogService.js';
import { emitToChatRoom, getSocketIo } from '../socket/ioRegistry.js';
import { notifyChatMentions } from '../utils/chatMentions.js';
import { getAuditMeta } from '../utils/auditMeta.js';

function parseId(param) {
  const id = Number(param);
  return Number.isInteger(id) ? id : null;
}

async function assertPollChatMember(userId, chatRoomId) {
  return prisma.chatMember.findUnique({
    where: { userId_chatRoomId: { userId, chatRoomId } },
  });
}

async function canManagePoll(reqUser, poll) {
  if (poll.authorId === reqUser.id) return true;
  if (reqUser.role === 'SUPER_ADMIN') return true;
  const m = await prisma.chatMember.findUnique({
    where: { userId_chatRoomId: { userId: reqUser.id, chatRoomId: poll.chatRoomId } },
  });
  return Boolean(m && (m.role === 'OWNER' || m.role === 'MODERATOR'));
}

const messageInclude = {
  author: { select: { id: true, name: true, profile: { select: { avatar: true } } } },
  reactions: { include: { user: { select: { id: true, name: true } } } },
  poll: { include: { options: { orderBy: { orderIndex: 'asc' } } } },
  replyTo: {
    include: {
      author: { select: { id: true, name: true, profile: { select: { avatar: true } } } },
    },
  },
};

export async function createPoll(req, res) {
  try {
    const userId = req.user.id;
    const {
      chatRoomId: rawRoomId,
      question,
      type,
      options,
      isAnonymous,
      allowChange,
      expiresAt,
    } = req.body || {};

    const chatRoomId = parseId(rawRoomId);
    if (chatRoomId == null) {
      return res.status(400).json({ message: 'Некорректный chatRoomId' });
    }

    if (!question || typeof question !== 'string' || !question.trim()) {
      return res.status(400).json({ message: 'Укажите вопрос' });
    }

    if (!Array.isArray(options) || options.length < 2) {
      return res.status(400).json({ message: 'Нужно минимум два варианта ответа' });
    }

    const pollType =
      type === 'MULTIPLE' || type === 'RANKING' ? type : 'SINGLE';

    const member = await assertPollChatMember(userId, chatRoomId);
    if (!member) {
      return res.status(403).json({ message: 'Вы не участник этого чата' });
    }

    const room = await prisma.chatRoom.findUnique({
      where: { id: chatRoomId },
      select: { name: true, cityId: true },
    });

    const poll = await prisma.poll.create({
      data: {
        chatRoomId,
        authorId: userId,
        question: question.trim(),
        type: pollType,
        cityId: room?.cityId ?? undefined,
        isAnonymous: Boolean(isAnonymous),
        allowChange: allowChange !== false,
        expiresAt: expiresAt ? new Date(expiresAt) : null,
        options: {
          create: options.map((text, idx) => ({
            text: String(text).trim().slice(0, 255),
            orderIndex: idx,
          })),
        },
      },
      include: { options: { orderBy: { orderIndex: 'asc' } } },
    });

    const message = await prisma.message.create({
      data: {
        chatRoomId,
        authorId: userId,
        pollId: poll.id,
        text: `📊 Опрос: ${poll.question}`,
      },
      include: messageInclude,
    });

    await prisma.chatRoom.update({
      where: { id: chatRoomId },
      data: { updatedAt: new Date() },
    });

    emitToChatRoom(chatRoomId, 'new-message', message);

    await notifyChatMentions({
      chatRoomId,
      chatRoomName: room?.name ?? 'чат',
      senderId: userId,
      senderName: req.user.name,
      messageId: message.id,
      text: message.text ?? '',
      io: getSocketIo(),
    });

    const otherMembers = await prisma.chatMember.findMany({
      where: { chatRoomId, NOT: { userId } },
      select: { userId: true },
    });

    if (otherMembers.length > 0) {
      await prisma.notification.createMany({
        data: otherMembers.map((m) => ({
          userId: m.userId,
          type: 'POLL_CREATED',
          title: 'Новый опрос в чате',
          body: `${req.user.name}: ${poll.question.slice(0, 120)}${poll.question.length > 120 ? '…' : ''}`,
          chatRoomId,
          pollId: poll.id,
          messageId: message.id,
          data: { chatRoomId, pollId: poll.id, messageId: message.id },
        })),
      });
    }

    res.status(201).json({ poll, message });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при создании опроса' });
  }
}

export async function getPoll(req, res) {
  try {
    const pollId = parseId(req.params.id);
    const userId = req.user.id;

    if (pollId == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }

    const poll = await prisma.poll.findUnique({
      where: { id: pollId },
      include: {
        options: {
          orderBy: { orderIndex: 'asc' },
          include: { votes: true },
        },
        votes: { where: { userId }, include: { option: true } },
        author: {
          select: { id: true, name: true, profile: { select: { avatar: true } } },
        },
      },
    });

    if (!poll) {
      return res.status(404).json({ message: 'Опрос не найден' });
    }

    const member = await assertPollChatMember(userId, poll.chatRoomId);
    if (!member) {
      return res.status(403).json({ message: 'Нет доступа к этому опросу' });
    }

    const totalVotes = await prisma.pollVote.count({ where: { pollId } });

    const optionsWithStats = poll.options.map((opt) => ({
      ...opt,
      votesCount: opt.votes.length,
      percentage: totalVotes > 0 ? (opt.votes.length / totalVotes) * 100 : 0,
    }));

    const userVotes = poll.votes.map((v) => v.optionId);

    res.json({
      ...poll,
      options: optionsWithStats,
      totalVotes,
      userVote: userVotes[0] ?? null,
      userVotes,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при получении опроса' });
  }
}

export async function vote(req, res) {
  try {
    const pollId = parseId(req.params.id);
    const userId = req.user.id;
    const { optionIds, ranks } = req.body || {};

    if (pollId == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }

    const poll = await prisma.poll.findUnique({
      where: { id: pollId },
      include: {
        options: { select: { id: true } },
        votes: { where: { userId } },
      },
    });

    if (!poll) {
      return res.status(404).json({ message: 'Опрос не найден' });
    }

    const member = await assertPollChatMember(userId, poll.chatRoomId);
    if (!member) {
      return res.status(403).json({ message: 'Нет доступа к опросу' });
    }

    if (!poll.isActive) {
      return res.status(403).json({ message: 'Опрос закрыт' });
    }
    if (poll.expiresAt && new Date(poll.expiresAt) < new Date()) {
      return res.status(403).json({ message: 'Опрос завершён' });
    }

    const existingVote = poll.votes.length > 0;
    if (existingVote && !poll.allowChange) {
      return res.status(403).json({ message: 'Вы уже проголосовали, изменить голос нельзя' });
    }

    const validIds = new Set(poll.options.map((o) => o.id));

    const validateOptionIds = (ids) => {
      if (!Array.isArray(ids) || ids.length === 0) return false;
      return ids.every((id) => validIds.has(Number(id)));
    };

    if (poll.type === 'SINGLE') {
      const ids = Array.isArray(optionIds) ? optionIds.map(Number) : [];
      if (ids.length !== 1 || !validateOptionIds(ids)) {
        return res.status(400).json({ message: 'Выберите один вариант' });
      }
      await prisma.$transaction(async (tx) => {
        await tx.pollVote.deleteMany({ where: { pollId, userId } });
        await tx.pollVote.create({
          data: { pollId, optionId: ids[0], userId },
        });
      });
    } else if (poll.type === 'MULTIPLE') {
      const ids = Array.isArray(optionIds) ? [...new Set(optionIds.map(Number))] : [];
      if (!ids.every((id) => validIds.has(id))) {
        return res.status(400).json({ message: 'Некорректные варианты' });
      }
      await prisma.$transaction(async (tx) => {
        await tx.pollVote.deleteMany({ where: { pollId, userId } });
        if (ids.length > 0) {
          await tx.pollVote.createMany({
            data: ids.map((optionId) => ({ pollId, optionId, userId })),
          });
        }
      });
    } else if (poll.type === 'RANKING') {
      if (!ranks || typeof ranks !== 'object') {
        return res.status(400).json({ message: 'Передайте ranks { optionId: rank }' });
      }
      const entries = Object.entries(ranks).filter(([k]) => validIds.has(Number(k)));
      if (entries.length === 0) {
        return res.status(400).json({ message: 'Некорректное ранжирование' });
      }
      await prisma.$transaction(async (tx) => {
        await tx.pollVote.deleteMany({ where: { pollId, userId } });
        for (const [optionKey, rankVal] of entries) {
          const optionId = Number(optionKey);
          const rank = Number(rankVal);
          if (!Number.isInteger(rank)) continue;
          await tx.pollVote.create({
            data: { pollId, optionId, userId, rank },
          });
        }
      });
    }

    emitToChatRoom(poll.chatRoomId, 'poll-updated', { pollId });

    await createAuditLog({
      userId,
      action: 'VOTE',
      entity: 'POLL',
      entityId: pollId,
      newValue: { pollId, type: poll.type },
      ...getAuditMeta(req),
    });

    res.json({ message: 'Голос учтён' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при голосовании' });
  }
}

export async function getPollResults(req, res) {
  try {
    const pollId = parseId(req.params.id);
    const userId = req.user.id;

    if (pollId == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }

    const poll = await prisma.poll.findUnique({
      where: { id: pollId },
      include: {
        options: {
          orderBy: { orderIndex: 'asc' },
          include: { votes: { include: { user: true } } },
        },
        votes: true,
      },
    });

    if (!poll) {
      return res.status(404).json({ message: 'Опрос не найден' });
    }

    const member = await assertPollChatMember(userId, poll.chatRoomId);
    if (!member) {
      return res.status(403).json({ message: 'Нет доступа к опросу' });
    }

    const totalVotes = poll.votes.length;
    const optionsWithStats = poll.options.map((opt) => ({
      id: opt.id,
      text: opt.text,
      votesCount: opt.votes.length,
      percentage: totalVotes > 0 ? (opt.votes.length / totalVotes) * 100 : 0,
      voters: poll.isAnonymous
        ? []
        : opt.votes.map((v) => ({ id: v.user.id, name: v.user.name })),
    }));

    res.json({
      question: poll.question,
      type: poll.type,
      totalVotes,
      options: optionsWithStats,
      isAnonymous: poll.isAnonymous,
      isActive: poll.isActive,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при получении результатов' });
  }
}

export async function closePoll(req, res) {
  try {
    const pollId = parseId(req.params.id);

    if (pollId == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }

    const poll = await prisma.poll.findUnique({ where: { id: pollId } });
    if (!poll) {
      return res.status(404).json({ message: 'Опрос не найден' });
    }

    const allowed = await canManagePoll(req.user, poll);
    if (!allowed) {
      return res.status(403).json({ message: 'Недостаточно прав для закрытия опроса' });
    }

    await prisma.poll.update({
      where: { id: pollId },
      data: { isActive: false, expiresAt: new Date() },
    });

    const voters = await prisma.chatMember.findMany({
      where: { chatRoomId: poll.chatRoomId },
      select: { userId: true },
    });

    await prisma.notification.createMany({
      data: voters.map((v) => ({
        userId: v.userId,
        type: 'POLL_ENDED',
        title: 'Опрос завершён',
        body: poll.question.slice(0, 120) + (poll.question.length > 120 ? '…' : ''),
        chatRoomId: poll.chatRoomId,
        pollId: poll.id,
        data: { pollId: poll.id, chatRoomId: poll.chatRoomId },
      })),
    });

    emitToChatRoom(poll.chatRoomId, 'poll-updated', { pollId });

    res.json({ message: 'Опрос закрыт' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при закрытии опроса' });
  }
}
