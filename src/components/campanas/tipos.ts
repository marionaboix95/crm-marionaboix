export interface Metricas {
  comentarios: number;
  entregados: number;
  abiertos: number;
  errores: number;
}

export interface CampanaUI {
  id: string;
  nombre: string;
  activa: boolean;
  palabras: string;
  descripcion: string | null;
  recursoTipo: "archivo" | "enlace";
  recursoUrl: string | null;
  archivoKey: string | null;
  archivoNombre: string | null;
  archivoMime: string | null;
  pedirDatos: string[];
  preguntaExtra: string | null;
  mensaje: string;
  despues: "setting" | "solo_entregar";
  etapaId: string | null;
  metricas: Metricas;
}

export interface DatosCampanas {
  campanas: CampanaUI[];
  etapas: Array<{ id: string; nombre: string }>;
  subidaActiva: boolean;
  enlaceContado: boolean;
  iaActiva: boolean;
  maximo: number;
  maximoMb: number;
  puedeEditar: boolean;
}
