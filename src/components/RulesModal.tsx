import React from 'react';
import { BookOpen, X } from 'lucide-react';

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
}

export const RulesModal: React.FC<RulesModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl max-h-[88dvh] flex flex-col rounded-2xl border border-[#C89B3C]/35 bg-[#111723] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-[#C89B3C]" />
            <h2 className="font-display text-lg font-bold text-[#F5E6C4]">
              Guía Rápida de La Resistencia: Ávalon
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Cerrar reglamento"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto thin-scroll space-y-5 text-sm text-slate-300 leading-relaxed">
          <section>
            <h3 className="font-display text-base font-bold text-[#C89B3C] mb-1.5">
              Objetivo de los Bandos
            </h3>
            <p>
              <strong className="text-sky-300">Paladines de Arturo (Bien):</strong> Ganan al
              completar con éxito <strong>3 gestas</strong> sin que Merlín sea descubierto.
            </p>
            <p className="mt-1.5">
              <strong className="text-rose-300">Esbirros de Mordred (Mal):</strong> Ganan si
              hacen fracasar <strong>3 gestas</strong>, si se rechazan{' '}
              <strong>5 propuestas de equipo consecutivas</strong>, o si el{' '}
              <strong>Asesino elimina a Merlín</strong> al final de la partida.
            </p>
          </section>

          <section>
            <h3 className="font-display text-base font-bold text-[#C89B3C] mb-1.5">
              Desarrollo de cada Ronda
            </h3>
            <ol className="list-decimal list-inside space-y-1.5">
              <li>
                <strong>Formación del equipo:</strong> El Líder actual elige al equipo de la
                misión en su celular (puede incluirse). Todos debaten cara a cara y votan en
                secreto Aprobar o Rechazar.
              </li>
              <li>
                <strong>Votación:</strong> Si la mayoría aprueba, el equipo parte a la gesta.
                Si empata o rechaza, avanza el marcador de votaciones y el liderazgo pasa al
                siguiente jugador.
              </li>
              <li>
                <strong>Ejecución de la gesta:</strong> Cada integrante del equipo envía en
                secreto Éxito o Fracaso. Los Paladines deben apoyar con Éxito; basta 1 Fracaso
                para sabotear (o 2 en misiones especiales de 7+ jugadores).
              </li>
            </ol>
          </section>

          <section>
            <h3 className="font-display text-base font-bold text-[#C89B3C] mb-1.5">
              Roles Especiales
            </h3>
            <ul className="space-y-1.5">
              <li>
                <strong className="text-sky-300">Merlín (Obligatorio):</strong> Conoce a todos
                los esbirros del Mal (excepto Mordred), pero debe ocultarse.
              </li>
              <li>
                <strong className="text-rose-300">Asesino (Obligatorio):</strong> Si el Bien
                gana 3 gestas, ejecuta un tiro final contra quien crea que es Merlín.
              </li>
              <li>
                <strong className="text-sky-300">Percival:</strong> Ve a Merlín y a Morgana sin
                saber quién es quién.
              </li>
              <li>
                <strong className="text-rose-300">Morgana:</strong> Se muestra como Merlín ante
                Percival.
              </li>
              <li>
                <strong className="text-rose-300">Mordred:</strong> Invisible para Merlín.
              </li>
              <li>
                <strong className="text-rose-300">Oberón:</strong> No conoce ni es conocido por
                los demás esbirros (pero Merlín sí lo ve).
              </li>
            </ul>
          </section>

          <section>
            <h3 className="font-display text-base font-bold text-[#C89B3C] mb-1.5">
              Reglas Opcionales
            </h3>
            <ul className="space-y-1.5">
              <li>
                <strong className="text-emerald-300">La Dama del Lago:</strong> Comienza en manos
                del último jugador en orden de turnos. Tras completarse las gestas 2, 3 y 4, el
                portador elige a otro jugador para ver en secreto su lealtad (Bien o Mal), y luego
                le entrega la ficha. Quien ya usó la Dama no puede ser investigado después.
              </li>
              <li>
                <strong className="text-amber-300">Elección de Objetivo o Misión:</strong> Permite
                al Líder elegir qué gesta intentar en cada ronda sin seguir el orden 1→5. La 5.ª
                gesta solo puede elegirse cuando el Bien ya suma al menos 2 éxitos.
              </li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
};
