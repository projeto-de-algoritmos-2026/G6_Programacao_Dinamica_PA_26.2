import React from 'react';
import { useGameStore } from '../store/gameStore.js';

/**
 * Camada completa de efeitos visuais orgânicos na tela ao interagir com monstros:
 * - Sangue arterial & respingos nos cantos + visão em túnel/zumbido em HP crítico
 * - Cortes diagonais de garras sangrentas ao levar golpe melee
 * - Estática VHS, scanlines, aberração cromática e barra de tracking com entidades analógicas
 * - Olhos espiando nos 4 cantos escuros com stalkers/watchers
 * - Bafo quente / névoa condensada na lente com a MalO
 * - Geada/névoa abissal fria perto de criaturas aquáticas/gélidas
 * - Distorção neon doentia perto de entidades do Partyroom/Kitty/Cartoon Cat
 * - Pulso de susto no bote/perseguição à queima-roupa
 */
export const EncounterFxOverlay: React.FC = () => {
  const { hp, encounterFx } = useGameStore();
  const {
    blood,
    clawSlash,
    staticLevel,
    eyesLevel,
    maloBreath,
    frostLevel,
    partyGlitch,
    terrorPulse,
    flashbang,
  } = encounterFx;

  const lowHpFactor = hp <= 38 ? (38 - hp) / 38 : 0;
  const criticalTunnel = hp <= 26 ? (26 - hp) / 26 : 0;
  const totalBlood = Math.min(1, Math.max(blood, lowHpFactor * 0.72));

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {/* 1. SANGUE AO TOMAR DANO & VIDA BAIXA */}
      {totalBlood > 0.02 && (
        <div
          className="absolute inset-0 transition-opacity duration-100"
          style={{ opacity: totalBlood }}
        >
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(120,0,0,0) 40%, rgba(127,12,18,0.55) 78%, rgba(69,4,8,0.94) 100%)',
            }}
          />
          <svg
            viewBox="0 0 1000 600"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full opacity-85"
          >
            <g fill="#7f0b12">
              <circle cx="58" cy="48" r="24" opacity="0.72" />
              <circle cx="92" cy="74" r="9" opacity="0.78" />
              <circle cx="34" cy="98" r="13" opacity="0.68" />
              <path d="M55 62 C52 108 61 138 56 172 C53 190 64 190 62 170 C59 136 65 104 62 62 Z" opacity="0.65" />
              <circle cx="944" cy="54" r="28" opacity="0.74" />
              <circle cx="902" cy="88" r="10" opacity="0.72" />
              <path d="M948 70 C944 126 954 162 949 208 C946 224 956 224 955 204 C952 158 958 122 954 70 Z" opacity="0.66" />
              <circle cx="72" cy="548" r="32" opacity="0.7" />
              <circle cx="122" cy="570" r="14" opacity="0.66" />
              <circle cx="928" cy="544" r="34" opacity="0.72" />
              <circle cx="878" cy="566" r="12" opacity="0.68" />
              <circle cx="842" cy="526" r="6" opacity="0.65" />
            </g>
          </svg>
        </div>
      )}

      {/* 2. CORTES DE GARRAS DIAGONAIS AO LEVAR GOLPE MELEE */}
      {clawSlash > 0.03 && (
        <svg
          viewBox="0 0 1000 600"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full"
          style={{
            opacity: Math.min(0.95, clawSlash),
            filter: 'drop-shadow(0 0 10px rgba(220,38,38,0.85))',
          }}
        >
          <path d="M180 70 Q430 220 770 475 Q440 245 160 95 Z" fill="#dc2626" opacity="0.88" />
          <path d="M245 45 Q510 205 835 440 Q520 228 225 68 Z" fill="#ef4444" opacity="0.92" />
          <path d="M135 120 Q380 275 710 520 Q395 296 118 142 Z" fill="#991b1b" opacity="0.82" />
        </svg>
      )}

      {/* 3. ESTÁTICA VHS & BARRA DE TRACKING ANALÓGICA */}
      {staticLevel > 0.03 && (
        <div
          className="absolute inset-0 mix-blend-screen"
          style={{ opacity: Math.min(0.88, staticLevel * 0.92) }}
        >
          <div
            className="absolute inset-0"
            style={{
              backgroundImage:
                'repeating-linear-gradient(0deg, rgba(255,255,255,0.15) 0px, rgba(0,0,0,0.36) 2px, transparent 3px, transparent 5px)',
            }}
          />
          <div
            className="absolute inset-x-0 h-14 bg-gradient-to-b from-transparent via-white/25 to-transparent animate-pulse"
            style={{
              top: `${Math.round((Date.now() * 0.08) % 88)}%`,
              boxShadow: '0 0 18px rgba(248, 113, 113, 0.35), 0 0 28px rgba(56, 189, 248, 0.25)',
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse at center, transparent 48%, rgba(18, 12, 24, 0.72) 100%)',
              boxShadow: 'inset 3px 0 0 rgba(239,68,68,0.3), inset -3px 0 0 rgba(56,189,248,0.3)',
            }}
          />
        </div>
      )}

      {/* 4. OLHOS ESPIANDO NOS CANTOS DA TELA */}
      {eyesLevel > 0.05 && (
        <div
          className="absolute inset-0 transition-opacity duration-200"
          style={{ opacity: Math.min(0.92, eyesLevel) }}
        >
          {[
            { cls: 'top-6 left-7', rot: '-8deg', scale: 1.0 },
            { cls: 'top-8 right-8', rot: '10deg', scale: 0.92 },
            { cls: 'bottom-16 left-9', rot: '6deg', scale: 0.88 },
            { cls: 'bottom-20 right-9', rot: '-12deg', scale: 0.96 },
          ].map((pos, idx) => (
            <div
              key={idx}
              className={`absolute ${pos.cls} flex items-center gap-3`}
              style={{
                transform: `rotate(${pos.rot}) scale(${pos.scale})`,
                filter: 'drop-shadow(0 0 10px rgba(255,255,255,0.45))',
              }}
            >
              {[0, 1].map((eye) => (
                <div
                  key={eye}
                  className="relative w-8 h-4 rounded-[100%] bg-zinc-100/90 overflow-hidden flex items-center justify-center border border-black/80"
                  style={{ boxShadow: 'inset 0 0 6px rgba(0,0,0,0.85)' }}
                >
                  <div
                    className="w-2.5 h-2.5 rounded-full bg-black"
                    style={{
                      transform: `translate(${idx % 2 === 0 ? 3 : -3}px, ${idx < 2 ? 1.5 : -1.5}px)`,
                    }}
                  >
                    <div className="w-0.5 h-0.5 rounded-full bg-white/90 ml-0.5 mt-0.5" />
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      {/* 5. BAFO QUENTE / NÉVOA CONDENSADA DA MALO NA LENTE */}
      {maloBreath > 0.04 && (
        <div
          className="absolute inset-0 transition-opacity duration-200"
          style={{ opacity: Math.min(0.92, maloBreath) }}
        >
          <div
            className="absolute -bottom-16 left-1/2 -translate-x-1/2 w-[115vw] h-[54vh] rounded-[100%] blur-2xl animate-pulse"
            style={{
              background:
                'radial-gradient(ellipse at bottom, rgba(255,232,238,0.46) 0%, rgba(251,207,232,0.22) 45%, transparent 78%)',
            }}
          />
          <div
            className="absolute bottom-0 left-0 w-[44vw] h-[42vh] blur-2xl"
            style={{
              background:
                'radial-gradient(circle at bottom left, rgba(255,240,245,0.34) 0%, transparent 72%)',
            }}
          />
          <div
            className="absolute bottom-0 right-0 w-[44vw] h-[42vh] blur-2xl"
            style={{
              background:
                'radial-gradient(circle at bottom right, rgba(255,240,245,0.34) 0%, transparent 72%)',
            }}
          />
        </div>
      )}

      {/* 6. GEADA / PRESSÃO ABISSAL FRIA (Ningen, Angler, Leviathan, Drowned Husk, Wendigo) */}
      {frostLevel > 0.04 && (
        <div
          className="absolute inset-0 transition-opacity duration-200"
          style={{
            opacity: Math.min(0.85, frostLevel),
            background:
              'radial-gradient(ellipse at center, transparent 48%, rgba(125, 211, 252, 0.24) 82%, rgba(14, 116, 144, 0.62) 100%)',
          }}
        />
      )}

      {/* 7. DISTORÇÃO NEON DOENTIA (Partygoer, Party Host, Kitty, Plush, Cartoon Cat) */}
      {partyGlitch > 0.04 && (
        <div
          className="absolute inset-0 transition-opacity duration-200 mix-blend-screen"
          style={{
            opacity: Math.min(0.55, partyGlitch * 0.6),
            background:
              'radial-gradient(ellipse at center, transparent 52%, rgba(236, 72, 153, 0.26) 84%, rgba(250, 204, 21, 0.34) 100%)',
          }}
        />
      )}

      {/* 8. VISÃO EM TÚNEL & PULSO DE SUSTO */}
      {(terrorPulse > 0.02 || criticalTunnel > 0.02) && (
        <div
          className="absolute inset-0"
          style={{
            opacity: Math.min(0.88, Math.max(terrorPulse * 0.78, criticalTunnel * 0.7)),
            background:
              'radial-gradient(circle at center, transparent 26%, rgba(4, 2, 8, 0.94) 95%)',
          }}
        />
      )}

      {/* 9. CLARÃO CEGANTE PvP (FLASHBANG 188) */}
      {flashbang > 0.02 && (
        <div
          className="absolute inset-0 bg-white"
          style={{
            opacity: Math.min(0.98, flashbang * 1.15),
          }}
        />
      )}
    </div>
  );
};
