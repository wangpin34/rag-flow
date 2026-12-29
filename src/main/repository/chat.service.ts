import { prismaService } from './prisma.service';

export interface CreateChatData {
  title: string;
  modelId: number;
  collectionId?: number | null;
}

export interface CreateMessageData {
  chatId: number;
  role: 'user' | 'assistant' | 'system';
  content: string;
  metadata?: any;
}

export interface UpdateChatData {
  title?: string;
  modelId?: number;
  collectionId?: number | null;
  isPinned?: boolean;
  isArchived?: boolean;
}

class ChatService {
  /**
   * Create a new chat conversation
   */
  async create(data: CreateChatData) {
    return prismaService.db.chat.create({
      data: {
        title: data.title,
        modelId: data.modelId,
        collectionId: data.collectionId ?? null,
      },
      include: {
        model: {
          include: {
            provider: true,
          },
        },
      },
    });
  }

  /**
   * Find a chat by ID
   */
  async findById(id: number) {
    return prismaService.db.chat.findUnique({
      where: { id },
      include: {
        model: {
          include: {
            provider: true,
          },
        },
        messages: {
          orderBy: {
            createdAt: 'asc',
          },
        },
      },
    });
  }

  /**
   * Find chats (active by default, or archived) with pagination.
   * Pinned chats come first, then most recently updated.
   */
  async findAll(page: number = 1, pageSize: number = 20, archived: boolean = false) {
    const skip = (page - 1) * pageSize;
    const where = { isArchived: archived };
    
    const [chats, total] = await Promise.all([
      prismaService.db.chat.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: [{ isPinned: 'desc' }, { updatedAt: 'desc' }],
        include: {
          model: {
            include: {
              provider: true,
            },
          },
          messages: {
            take: 1,
            orderBy: {
              createdAt: 'asc',
            },
          },
        },
      }),
      prismaService.db.chat.count({ where }),
    ]);

    return {
      chats,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  /**
   * Update a chat
   */
  async update(id: number, data: UpdateChatData) {
    // Pinning/archiving is organisation, not activity: keep the recency order intact
    const organisationOnly = Object.keys(data).every((k) => k === 'isPinned' || k === 'isArchived');
    const current = organisationOnly
      ? await prismaService.db.chat.findUnique({ where: { id }, select: { updatedAt: true } })
      : null;
    return prismaService.db.chat.update({
      where: { id },
      data: current ? { ...data, updatedAt: current.updatedAt } : data,
      include: {
        model: {
          include: {
            provider: true,
          },
        },
      },
    });
  }

  /**
   * Delete a chat and all its messages
   */
  async delete(id: number) {
    return prismaService.db.chat.delete({
      where: { id },
    });
  }

  /**
   * Add a message to a chat
   */
  async addMessage(data: CreateMessageData) {
    const message = await prismaService.db.message.create({
      data: {
        chatId: data.chatId,
        role: data.role,
        content: data.content,
        metadata: data.metadata ? JSON.stringify(data.metadata) : null,
      },
    });

    // Update chat's updatedAt timestamp
    await prismaService.db.chat.update({
      where: { id: data.chatId },
      data: {
        updatedAt: new Date(),
      },
    });

    return message;
  }

  /**
   * Get all messages for a chat
   */
  async getMessages(chatId: number) {
    return prismaService.db.message.findMany({
      where: { chatId },
      orderBy: {
        createdAt: 'asc',
      },
    });
  }

  /**
   * Delete a message
   */
  async deleteMessage(id: number) {
    return prismaService.db.message.delete({
      where: { id },
    });
  }

  /**
   * Get chat statistics
   */
  async getStatistics() {
    const [totalChats, totalMessages] = await Promise.all([
      prismaService.db.chat.count(),
      prismaService.db.message.count(),
    ]);

    return {
      totalChats,
      totalMessages,
      averageMessagesPerChat: totalChats > 0 ? totalMessages / totalChats : 0,
    };
  }
}

export const chatService = new ChatService();
