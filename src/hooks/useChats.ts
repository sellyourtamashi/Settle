import { useCallback, useEffect, useRef, useState } from 'react';
import { ChatTurn } from '../lib/ai';
import { formatPassages, type Citation } from '../lib/answer';
import { Chat, Message, loadChats, newId, saveChats, titleFrom } from '../lib/chats';
import type { Engine } from '../lib/engine';
import { groundedPrompt } from '../lib/prompts';
import { retrieve } from '../lib/retrieve';

function turns(messages: Message[]): ChatTurn[] {
  return messages
    .filter((message) => !message.error && message.content)
    .map((message) => ({ role: message.role, content: message.content }));
}

function searchQueries(earlier: ChatTurn[], question: string): string[] {
  const lastQuestion = [...earlier].reverse().find((turn) => turn.role === 'user')?.content;
  return lastQuestion
    ? [
        question,
        `${lastQuestion}
${question}`,
      ]
    : [question];
}

export function useChats(engine: Engine | null) {
  const [chats, setChats] = useState<Chat[]>(loadChats);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [streaming, setStreaming] = useState(false);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!streaming) saveChats(chats);
  }, [chats, streaming]);

  const active = chats.find((chat) => chat.id === activeId) ?? null;

  const updateChat = useCallback((id: string, change: (chat: Chat) => Chat) => {
    setChats((current) => current.map((chat) => (chat.id === id ? change(chat) : chat)));
  }, []);

  const send = useCallback(
    async (text: string) => {
      const content = text.trim();
      if (!content || streaming) return;

      const userMessage: Message = { id: newId(), role: 'user', content };
      const reply: Message = { id: newId(), role: 'assistant', content: '', status: 'searching' };
      const now = Date.now();
      let chatId = activeId;
      let previous: Message[] = [];

      if (chatId && active) {
        previous = active.messages;
        updateChat(chatId, (chat) => ({
          ...chat,
          updatedAt: now,
          messages: [...chat.messages, userMessage, reply],
        }));
      } else {
        chatId = newId();
        const chat: Chat = {
          id: chatId,
          title: titleFrom(content),
          createdAt: now,
          updatedAt: now,
          messages: [userMessage, reply],
        };
        setChats((current) => [chat, ...current]);
        setActiveId(chatId);
      }

      const id = chatId;
      const abort = new AbortController();
      controller.current = abort;
      setStreaming(true);

      const setReply = (change: (message: Message) => Message) =>
        updateChat(id, (chat) => ({
          ...chat,
          messages: chat.messages.map((message) => (message.id === reply.id ? change(message) : message)),
        }));

      try {
        if (!engine) throw new Error('Add your Zhipu key in Settings to get answers.');
        const earlier = turns(previous);
        const citations: Citation[] = await retrieve(searchQueries(earlier, content));
        if (abort.signal.aborted) return;
        setReply((message) => ({ ...message, status: undefined, citations }));

        const messages: ChatTurn[] = [
          { role: 'system', content: groundedPrompt(formatPassages(citations)) },
          ...earlier.slice(-4),
          { role: 'user', content },
        ];
        for await (const piece of engine.stream(messages, abort.signal)) {
          setReply((message) => ({ ...message, content: message.content + piece }));
        }
      } catch (error) {
        if (!abort.signal.aborted) {
          const text = error instanceof Error ? error.message : 'Something went wrong. Try again.';
          setReply((message) => ({ ...message, status: undefined, error: text }));
        }
      } finally {
        setReply((message) => ({ ...message, status: undefined }));
        controller.current = null;
        setStreaming(false);
        setChats((current) => [...current].sort((a, b) => b.updatedAt - a.updatedAt));
      }
    },
    [engine, streaming, activeId, active, updateChat],
  );

  const stop = useCallback(() => controller.current?.abort(), []);

  const deleteChat = useCallback(
    (id: string) => {
      setChats((current) => current.filter((chat) => chat.id !== id));
      if (activeId === id) setActiveId(null);
    },
    [activeId],
  );

  const clearAll = useCallback(() => {
    setChats([]);
    setActiveId(null);
  }, []);

  return { chats, active, activeId, setActiveId, streaming, send, stop, deleteChat, clearAll };
}
