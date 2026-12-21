import { useEffect, useRef, useState } from 'react';
import { Send, Smile, X } from 'lucide-react';
import { ChatMessage } from '../game/multiplayer';

interface RoomChatProps {
  roomName: string;
  connected: boolean;
  myUid: string;
  messages: ChatMessage[];
  onSend: (text: string) => boolean;
  onClose: () => void;
}

const QUICK_EMOJIS = [
  '😀', '😂', '😍', '😎', '😅', '😱',
  '👍', '👏', '🔥', '❤️', '💯', '🙏',
  '🎣', '🐟', '🦈', '🏆', '🚤', '🌙',
];

function formatTime(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function RoomChat({
  roomName,
  connected,
  myUid,
  messages,
  onSend,
  onClose,
}: RoomChatProps) {
  const [draft, setDraft] = useState('');
  const [showEmojis, setShowEmojis] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    if (onSend(clean)) {
      setDraft('');
      setShowEmojis(false);
    }
  };

  const handleInsertEmoji = (emoji: string) => {
    setDraft((prev) => `${prev}${emoji}`.slice(0, 160));
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <div
      className="fixed top-14 right-3 z-40 flex w-[min(92vw,340px)] flex-col overflow-hidden rounded-xl border-2 border-[#a87f3d]/85 bg-[#1a130d]/95 text-[#f4ecdd] shadow-2xl shop-panel-in sm:top-16 sm:right-5"
      style={{ maxHeight: 'min(72vh, 360px)' }}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={handleKeyDown}
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#4a3624] bg-[#241911] px-3 py-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#faf2e1]">
            <span
              className={`h-2 w-2 rounded-full ${
                connected ? 'bg-[#7ee09b]' : 'bg-[#d9a13b]'
              }`}
            />
            Chat da Sala
          </div>
          <div className="truncate text-[10px] text-[#baa98b]">
            {connected ? `${roomName} · Conectado` : 'Reconectando...'}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-7 w-7 items-center justify-center rounded-md border border-[#6b5239] bg-[#2e2217] text-[#e5dac4] hover:bg-[#3f2e1f]"
          aria-label="Fechar chat"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Messages */}
      <div className="wood-scroll flex-1 space-y-1.5 overflow-y-auto px-3 py-2.5 text-xs">
        {messages.length === 0 ? (
          <div className="py-6 text-center text-[11px] text-[#a9987c]">
            Nenhuma mensagem ainda. Mande um oi para a sala! 🎣
          </div>
        ) : (
          messages.map((m) => {
            if (m.isSystem) {
              return (
                <div
                  key={m.msgId}
                  className="rounded-md bg-[#162a1d]/85 px-2 py-1 text-center text-[10px] font-medium text-[#9ce6b3]"
                >
                  {m.text}
                </div>
              );
            }
            const isMine = m.senderUid === myUid;
            return (
              <div
                key={m.msgId}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div className="mb-0.5 flex items-baseline gap-1.5 text-[10px]">
                  <span
                    className={`font-bold ${
                      isMine ? 'text-[#8fd4a4]' : 'text-[#e6ba62]'
                    }`}
                  >
                    {isMine ? 'Você' : m.senderName}
                  </span>
                  <span className="font-mono text-[#8e7d63]">Nv.{m.senderLevel}</span>
                  <span className="font-mono text-[#7c6d56]">{formatTime(m.ts)}</span>
                </div>
                <div
                  className={`max-w-[88%] break-words rounded-lg px-2.5 py-1.5 text-xs leading-snug select-text ${
                    isMine
                      ? 'border border-[#5f9e73]/55 bg-[#1e3d28] text-[#eefaf1]'
                      : 'border border-[#59432d] bg-[#2a1e15] text-[#f4ecdd]'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            );
          })
        )}
        <div ref={listEndRef} />
      </div>

      {/* Quick Emoji Picker */}
      {showEmojis && (
        <div className="grid grid-cols-6 gap-1 border-t border-[#4a3624] bg-[#211710] px-2.5 py-2">
          {QUICK_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => handleInsertEmoji(emoji)}
              className="flex h-8 items-center justify-center rounded-md text-lg transition hover:bg-[#38281b] active:scale-90"
              aria-label={`Inserir ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      {/* Input & Send */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-1.5 border-t border-[#4a3624] bg-[#16100b] p-2"
      >
        <button
          type="button"
          onClick={() => setShowEmojis((v) => !v)}
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition active:scale-95 ${
            showEmojis
              ? 'border-[#e0b564] bg-[#3b2c1d] text-[#fae09e]'
              : 'border-[#5e482e] bg-[#241a12] text-[#dfd1b7] hover:bg-[#332519]'
          }`}
          title="Emojis"
          aria-label="Abrir emojis"
        >
          <Smile className="h-4 w-4" />
        </button>
        <input
          ref={inputRef}
          type="text"
          maxLength={160}
          placeholder={connected ? 'Escreva uma mensagem...' : 'Conectando...'}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className="h-9 min-w-0 flex-1 select-text rounded-lg border border-[#6b5239] bg-[#120d08] px-2.5 text-xs text-[#f7efe0] placeholder-[#8f7d64] focus:border-[#e0b564] focus:outline-none"
        />
        <button
          type="submit"
          disabled={!connected || !draft.trim()}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#e0b564] bg-[#b58333] text-[#1b1209] transition hover:bg-[#c8943d] active:scale-95 disabled:opacity-45"
          title="Enviar mensagem"
          aria-label="Enviar mensagem"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
