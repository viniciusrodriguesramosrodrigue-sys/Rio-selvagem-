import { useState } from 'react';
import { Check, Glasses, X } from 'lucide-react';
import {
  DEFAULT_SKIN,
  HAIR_COLORS,
  HAT_COLORS,
  HAT_STYLES,
  SHIRT_COLORS,
  SHORTS_COLORS,
  SKIN_TONES,
} from '../game/profileService';
import { PlayerProfile, PlayerSkin } from '../game/types';
import { PlayerAvatar } from './PlayerAvatar';

interface ProfileSetupModalProps {
  uid: string;
  initialProfile?: PlayerProfile | null;
  defaultDisplayName?: string;
  isEditing?: boolean;
  onSave: (profile: PlayerProfile) => Promise<void>;
  onCancel?: () => void;
}

export function ProfileSetupModal({
  uid,
  initialProfile,
  defaultDisplayName = '',
  isEditing = false,
  onSave,
  onCancel,
}: ProfileSetupModalProps) {
  const [displayName, setDisplayName] = useState(
    initialProfile?.displayName ?? defaultDisplayName.slice(0, 32)
  );
  const [birthDate, setBirthDate] = useState(initialProfile?.birthDate ?? '2005-01-01');
  const [skin, setSkin] = useState<PlayerSkin>(initialProfile?.skin ?? { ...DEFAULT_SKIN });
  const [skinTab, setSkinTab] = useState<'corpo' | 'chapeu'>('corpo');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = displayName.trim();
    if (cleanName.length < 2 || cleanName.length > 32) {
      setError('Digite um nome entre 2 e 32 letras.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
      setError('Informe uma data de nascimento válida.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave({
        uid,
        displayName: cleanName,
        birthDate,
        skin,
      });
    } catch {
      setError('Não foi possível salvar seu perfil. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  const swatchRow = (
    label: string,
    options: { label: string; hex: string }[],
    selected: string,
    onPick: (hex: string) => void
  ) => (
    <div>
      <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-[#cbbca1]">
        {label}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {options.map((opt) => {
          const active = selected.toLowerCase() === opt.hex.toLowerCase();
          return (
            <button
              key={opt.hex}
              type="button"
              onClick={() => onPick(opt.hex)}
              title={opt.label}
              className={`relative h-7 w-7 rounded-full border-2 transition active:scale-90 ${
                active
                  ? 'border-[#f5d58a] ring-2 ring-[#b58333]/65'
                  : 'border-[#4a3624] hover:border-[#b98c44]'
              }`}
              style={{ backgroundColor: opt.hex }}
              aria-label={`${label}: ${opt.label}`}
            >
              {active && (
                <Check className="mx-auto h-3.5 w-3.5 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b120d]/80 p-2 sm:p-3 shop-backdrop-in">
      <form
        onSubmit={handleSubmit}
        className="wood-scroll max-h-[96dvh] w-full max-w-2xl overflow-y-auto rounded-xl border-2 border-[#b98c44] bg-[#211710]/98 p-3 text-left text-[#f4ecdd] shadow-2xl shop-panel-in sm:p-4"
      >
        <div className="flex items-center justify-between border-b border-[#4a3624] pb-1.5">
          <div>
            <h2 className="font-display text-lg font-bold text-[#faf2e1] sm:text-xl">
              {isEditing ? 'Editar Perfil e Skin' : 'Complete sua Conta'}
            </h2>
            <p className="text-[10px] text-[#cbbca1] sm:text-[11px]">
              Nome, data de nascimento e seu pescador
            </p>
          </div>
          {isEditing && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#6b5239] bg-[#2e2217] text-[#e5dac4] hover:bg-[#3f2e1f]"
              aria-label="Fechar"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="mt-2 grid grid-cols-1 gap-2.5 sm:mt-3 sm:grid-cols-[1fr_180px] sm:gap-4">
          {/* Left column: identity + customization controls */}
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[#cbbca1]">
                  Nome
                </label>
                <input
                  type="text"
                  maxLength={32}
                  placeholder="Seu nome no jogo"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[#6b5239] bg-[#140e09] px-2.5 text-xs text-[#f4ecdd] placeholder-[#8f7d64] focus:border-[#e0b564] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[#cbbca1]">
                  Data de nascimento
                </label>
                <input
                  type="date"
                  value={birthDate}
                  min="1920-01-01"
                  max="2020-12-31"
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[#6b5239] bg-[#140e09] px-2.5 text-xs text-[#f4ecdd] focus:border-[#e0b564] focus:outline-none"
                />
              </div>
            </div>

            {/* Customization tabs */}
            <div className="flex gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => setSkinTab('corpo')}
                className={`rounded-lg border px-3 py-1 text-xs font-semibold transition ${
                  skinTab === 'corpo'
                    ? 'border-[#e0b564] bg-[#b58333] text-[#1b1209]'
                    : 'border-[#5e482e] bg-[#2a1e14] text-[#dfd1b7] hover:bg-[#38271a]'
                }`}
              >
                Pele & Roupa
              </button>
              <button
                type="button"
                onClick={() => setSkinTab('chapeu')}
                className={`rounded-lg border px-3 py-1 text-xs font-semibold transition ${
                  skinTab === 'chapeu'
                    ? 'border-[#e0b564] bg-[#b58333] text-[#1b1209]'
                    : 'border-[#5e482e] bg-[#2a1e14] text-[#dfd1b7] hover:bg-[#38271a]'
                }`}
              >
                Chapéu & Óculos
              </button>
            </div>

            {skinTab === 'corpo' ? (
              <div className="space-y-2 rounded-lg border border-[#4a3624] bg-[#18110b]/80 p-2.5">
                {swatchRow('Tom de pele', SKIN_TONES, skin.skinTone, (skinTone) =>
                  setSkin((s) => ({ ...s, skinTone }))
                )}
                {swatchRow('Camisa', SHIRT_COLORS, skin.shirtColor, (shirtColor) =>
                  setSkin((s) => ({ ...s, shirtColor }))
                )}
                {swatchRow('Short', SHORTS_COLORS, skin.shortsColor, (shortsColor) =>
                  setSkin((s) => ({ ...s, shortsColor }))
                )}
                {swatchRow('Cabelo', HAIR_COLORS, skin.hairColor, (hairColor) =>
                  setSkin((s) => ({ ...s, hairColor }))
                )}
              </div>
            ) : (
              <div className="space-y-2.5 rounded-lg border border-[#4a3624] bg-[#18110b]/80 p-2.5">
                <div>
                  <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-[#cbbca1]">
                    Modelo do chapéu
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    {HAT_STYLES.map((style) => (
                      <button
                        key={style.id}
                        type="button"
                        onClick={() => setSkin((s) => ({ ...s, hatStyle: style.id }))}
                        className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                          skin.hatStyle === style.id
                            ? 'border-[#e0b564] bg-[#3b2c1d] text-[#fae09e]'
                            : 'border-[#4a3624] bg-[#211710] text-[#cbbca1] hover:border-[#8a6a3d]'
                        }`}
                      >
                        {style.label}
                      </button>
                    ))}
                  </div>
                </div>

                {skin.hatStyle !== 'none' &&
                  swatchRow('Cor do chapéu', HAT_COLORS, skin.hatColor, (hatColor) =>
                    setSkin((s) => ({ ...s, hatColor }))
                  )}

                <button
                  type="button"
                  onClick={() => setSkin((s) => ({ ...s, glasses: !s.glasses }))}
                  className={`flex h-9 w-full items-center justify-between rounded-lg border px-3 text-xs font-semibold transition ${
                    skin.glasses
                      ? 'border-[#8fd4a4] bg-[#1b3624] text-[#c7f2d4]'
                      : 'border-[#5e482e] bg-[#211710] text-[#ded1b8]'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Glasses className="h-4 w-4 text-[#e0b564]" />
                    Óculos escuros
                  </span>
                  <span className="font-mono text-[11px]">{skin.glasses ? 'Ligado' : 'Desligado'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Right column: live avatar preview & save CTA */}
          <div className="flex flex-col items-center justify-between rounded-xl border border-[#4a3624] bg-[#16100b] p-3 text-center">
            <PlayerAvatar skin={skin} size={160} className="rounded-xl shadow-lg" />
            <div className="mt-2 w-full">
              <div className="truncate font-display text-sm font-bold text-[#faf2e1]">
                {displayName.trim() || 'Pescador'}
              </div>
              <div className="text-[10px] text-[#baa98b]">
                A cor da pele e camisa aparece nas suas mãos 3D
              </div>
            </div>
            {error && (
              <p className="mt-2 w-full rounded-md border border-[#b04b38]/60 bg-[#3d1c16] px-2 py-1 text-[10px] text-[#ffd4cb]">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={saving}
              className="mt-2.5 h-10 w-full rounded-lg border-2 border-[#ebd08e] bg-[#b58333] text-xs font-bold text-[#1b1209] shadow-lg transition hover:bg-[#c8943d] active:scale-[0.98] disabled:opacity-60"
            >
              {saving ? 'Salvando...' : isEditing ? 'Salvar Skin' : 'Salvar e Liberar Jogo'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
