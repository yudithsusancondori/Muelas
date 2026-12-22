--
-- PostgreSQL database dump
--


-- Dumped from database version 19.0
-- Dumped by pg_dump version 19.0

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: btree_gist; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA public;


--
-- Name: EXTENSION btree_gist; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION btree_gist IS 'support for indexing common datatypes in GiST';


--
-- Name: unaccent; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA public;


--
-- Name: EXTENSION unaccent; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION unaccent IS 'text search dictionary that removes accents';


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: bloqueos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.bloqueos (
    id integer NOT NULL,
    doctor_id integer NOT NULL,
    fecha date NOT NULL,
    motivo text DEFAULT ''::text NOT NULL
);


--
-- Name: bloqueos_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.bloqueos_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: bloqueos_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.bloqueos_id_seq OWNED BY public.bloqueos.id;


--
-- Name: citas; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.citas (
    id integer NOT NULL,
    paciente_id integer NOT NULL,
    doctor_id integer NOT NULL,
    servicio_id integer NOT NULL,
    fecha date NOT NULL,
    inicio time without time zone NOT NULL,
    fin time without time zone NOT NULL,
    estado text DEFAULT 'pendiente'::text NOT NULL,
    motivo text DEFAULT ''::text NOT NULL,
    precio numeric(10,2) DEFAULT 0 NOT NULL,
    notas text DEFAULT ''::text NOT NULL,
    indicaciones text DEFAULT ''::text NOT NULL,
    creado_por integer,
    creado_en timestamp without time zone DEFAULT LOCALTIMESTAMP NOT NULL,
    CONSTRAINT citas_check CHECK ((fin > inicio)),
    CONSTRAINT citas_estado_check CHECK ((estado = ANY (ARRAY['pendiente'::text, 'confirmada'::text, 'en_sala'::text, 'atendida'::text, 'cancelada'::text, 'no_asistio'::text])))
);


--
-- Name: citas_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.citas_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: citas_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.citas_id_seq OWNED BY public.citas.id;


--
-- Name: configuracion; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.configuracion (
    clave text NOT NULL,
    valor text DEFAULT ''::text NOT NULL
);


--
-- Name: doctores; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.doctores (
    usuario_id integer NOT NULL,
    especialidad text DEFAULT 'Odontología general'::text NOT NULL,
    biografia text DEFAULT ''::text NOT NULL,
    colegiatura text DEFAULT ''::text NOT NULL,
    color text DEFAULT '#1f7a6c'::text NOT NULL
);


--
-- Name: horarios; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.horarios (
    id integer NOT NULL,
    doctor_id integer NOT NULL,
    dia integer NOT NULL,
    inicio time without time zone NOT NULL,
    fin time without time zone NOT NULL,
    CONSTRAINT horarios_check CHECK ((fin > inicio)),
    CONSTRAINT horarios_dia_check CHECK (((dia >= 0) AND (dia <= 6)))
);


--
-- Name: horarios_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.horarios_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: horarios_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.horarios_id_seq OWNED BY public.horarios.id;


--
-- Name: odontograma; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.odontograma (
    paciente_id integer NOT NULL,
    pieza integer NOT NULL,
    estado text NOT NULL,
    nota text DEFAULT ''::text NOT NULL,
    CONSTRAINT odontograma_estado_check CHECK ((estado = ANY (ARRAY['caries'::text, 'restaurado'::text, 'corona'::text, 'endodoncia'::text, 'ausente'::text]))),
    CONSTRAINT odontograma_pieza_check CHECK (((((pieza / 10) >= 1) AND ((pieza / 10) <= 4)) AND (((pieza % 10) >= 1) AND ((pieza % 10) <= 8))))
);


--
-- Name: preguntas; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.preguntas (
    id integer NOT NULL,
    pregunta text NOT NULL,
    respuesta text NOT NULL
);


--
-- Name: preguntas_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.preguntas_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: preguntas_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.preguntas_id_seq OWNED BY public.preguntas.id;


--
-- Name: recordatorios; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.recordatorios (
    id integer NOT NULL,
    doctor_id integer NOT NULL,
    cita_id integer,
    mensaje text NOT NULL,
    recordar_en timestamp without time zone NOT NULL,
    visto boolean DEFAULT false NOT NULL,
    creado_por integer,
    creado_en timestamp without time zone DEFAULT LOCALTIMESTAMP NOT NULL
);


--
-- Name: recordatorios_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.recordatorios_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: recordatorios_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.recordatorios_id_seq OWNED BY public.recordatorios.id;


--
-- Name: servicios; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.servicios (
    id integer NOT NULL,
    nombre text NOT NULL,
    descripcion text DEFAULT ''::text NOT NULL,
    duracion integer DEFAULT 30 NOT NULL,
    precio numeric(10,2) DEFAULT 0 NOT NULL,
    activo boolean DEFAULT true NOT NULL,
    orden integer DEFAULT 0 NOT NULL,
    CONSTRAINT servicios_duracion_check CHECK (((duracion >= 15) AND (duracion <= 240))),
    CONSTRAINT servicios_precio_check CHECK ((precio >= (0)::numeric))
);


--
-- Name: servicios_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.servicios_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: servicios_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.servicios_id_seq OWNED BY public.servicios.id;


--
-- Name: sesiones; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sesiones (
    token_hash text NOT NULL,
    usuario_id integer NOT NULL,
    expira timestamp with time zone NOT NULL
);


--
-- Name: testimonios; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.testimonios (
    id integer NOT NULL,
    autor text NOT NULL,
    texto text NOT NULL
);


--
-- Name: testimonios_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.testimonios_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: testimonios_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.testimonios_id_seq OWNED BY public.testimonios.id;


--
-- Name: usuarios; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.usuarios (
    id integer NOT NULL,
    nombre text NOT NULL,
    apellido text NOT NULL,
    documento text,
    email text,
    telefono text,
    clave_hash text,
    rol text DEFAULT 'paciente'::text NOT NULL,
    activo boolean DEFAULT true NOT NULL,
    creado_en timestamp without time zone DEFAULT LOCALTIMESTAMP NOT NULL,
    CONSTRAINT usuarios_rol_check CHECK ((rol = ANY (ARRAY['paciente'::text, 'doctor'::text, 'secretaria'::text, 'admin'::text])))
);


--
-- Name: usuarios_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.usuarios_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: usuarios_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.usuarios_id_seq OWNED BY public.usuarios.id;


--
-- Name: bloqueos id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bloqueos ALTER COLUMN id SET DEFAULT nextval('public.bloqueos_id_seq'::regclass);


--
-- Name: citas id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.citas ALTER COLUMN id SET DEFAULT nextval('public.citas_id_seq'::regclass);


--
-- Name: horarios id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.horarios ALTER COLUMN id SET DEFAULT nextval('public.horarios_id_seq'::regclass);


--
-- Name: preguntas id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.preguntas ALTER COLUMN id SET DEFAULT nextval('public.preguntas_id_seq'::regclass);


--
-- Name: recordatorios id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.recordatorios ALTER COLUMN id SET DEFAULT nextval('public.recordatorios_id_seq'::regclass);


--
-- Name: servicios id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.servicios ALTER COLUMN id SET DEFAULT nextval('public.servicios_id_seq'::regclass);


--
-- Name: testimonios id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.testimonios ALTER COLUMN id SET DEFAULT nextval('public.testimonios_id_seq'::regclass);


--
-- Name: usuarios id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuarios ALTER COLUMN id SET DEFAULT nextval('public.usuarios_id_seq'::regclass);


--
-- Data for Name: bloqueos; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: citas; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.citas VALUES (1, 6, 3, 1, '2026-11-30', '10:00:00', '10:30:00', 'atendida', 'Molestia al tomar frío', 50.00, 'Caries oclusal en 36. Se programa resina.', 'Evitar bebidas muy frías hasta la curación.', 2, '2026-12-21 08:00:00.884829');
INSERT INTO public.citas VALUES (2, 7, 4, 4, '2026-12-07', '16:00:00', '17:00:00', 'atendida', '', 180.00, '', 'Control en un mes.', 2, '2026-12-21 08:00:00.884829');
INSERT INTO public.citas VALUES (3, 6, 3, 3, '2026-12-21', '09:30:00', '10:30:00', 'confirmada', '', 120.00, '', '', 2, '2026-12-21 08:00:00.884829');
INSERT INTO public.citas VALUES (4, 7, 3, 2, '2026-12-21', '10:30:00', '11:00:00', 'pendiente', '', 90.00, '', '', 2, '2026-12-21 08:00:00.884829');
INSERT INTO public.citas VALUES (6, 7, 4, 4, '2026-12-21', '09:30:00', '10:30:00', 'confirmada', '', 180.00, '', '', 2, '2026-12-21 08:00:00.884829');
INSERT INTO public.citas VALUES (7, 8, 5, 8, '2026-12-21', '09:30:00', '10:00:00', 'pendiente', '', 70.00, '', '', 2, '2026-12-21 08:00:00.884829');
INSERT INTO public.citas VALUES (8, 6, 3, 2, '2026-12-28', '09:30:00', '10:00:00', 'pendiente', '', 90.00, '', '', 2, '2026-12-21 08:00:00.884829');
INSERT INTO public.citas VALUES (5, 8, 3, 1, '2026-12-21', '11:00:00', '11:30:00', 'pendiente', '', 50.00, '', '', 2, '2026-12-21 08:00:00.884829');


--
-- Data for Name: configuracion; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.configuracion VALUES ('nombre', 'Muelitas');
INSERT INTO public.configuracion VALUES ('lema', 'Consultorio dental');
INSERT INTO public.configuracion VALUES ('titulo', 'Tu próxima cita dental, sin llamadas ni esperas');
INSERT INTO public.configuracion VALUES ('intro', 'Elige el tratamiento, el doctor y la hora. Recepción confirma tu cita y tú llegas directo a tu turno.');
INSERT INTO public.configuracion VALUES ('nosotros', 'Somos un consultorio de barrio con atención general, ortodoncia y odontopediatría. Antes de cada tratamiento recibes un diagnóstico claro y un presupuesto por escrito.');
INSERT INTO public.configuracion VALUES ('telefono', '900 000 000');
INSERT INTO public.configuracion VALUES ('whatsapp', '');
INSERT INTO public.configuracion VALUES ('correo', 'contacto@muelitas.test');
INSERT INTO public.configuracion VALUES ('direccion', 'Av. Principal 123, segundo piso');
INSERT INTO public.configuracion VALUES ('horario', 'Lunes a viernes de 9:00 a 13:00 y de 15:00 a 19:00. Sábados de 9:00 a 13:00.');
INSERT INTO public.configuracion VALUES ('moneda', 'S/');
INSERT INTO public.configuracion VALUES ('facebook', '');
INSERT INTO public.configuracion VALUES ('instagram', '');
INSERT INTO public.configuracion VALUES ('aviso', '');


--
-- Data for Name: doctores; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.doctores VALUES (3, 'Odontología general y estética', 'Restauraciones, limpieza y diseño de sonrisa. Explica cada paso antes de empezar.', '', '#1f7a6c');
INSERT INTO public.doctores VALUES (4, 'Ortodoncia', 'Brackets y alineadores para adolescentes y adultos, con controles mensuales.', '', '#3a5fa8');
INSERT INTO public.doctores VALUES (5, 'Odontopediatría', 'Primera visita, sellantes y tratamiento para niños desde el primer diente.', '', '#b4552f');


--
-- Data for Name: horarios; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.horarios VALUES (12, 4, 1, '09:00:00', '13:00:00');
INSERT INTO public.horarios VALUES (13, 4, 1, '15:00:00', '19:00:00');
INSERT INTO public.horarios VALUES (14, 4, 2, '09:00:00', '13:00:00');
INSERT INTO public.horarios VALUES (15, 4, 2, '15:00:00', '19:00:00');
INSERT INTO public.horarios VALUES (16, 4, 3, '09:00:00', '13:00:00');
INSERT INTO public.horarios VALUES (17, 4, 3, '15:00:00', '19:00:00');
INSERT INTO public.horarios VALUES (18, 4, 4, '09:00:00', '13:00:00');
INSERT INTO public.horarios VALUES (19, 4, 4, '15:00:00', '19:00:00');
INSERT INTO public.horarios VALUES (20, 4, 5, '09:00:00', '13:00:00');
INSERT INTO public.horarios VALUES (21, 4, 5, '15:00:00', '19:00:00');
INSERT INTO public.horarios VALUES (22, 4, 6, '09:00:00', '13:00:00');
INSERT INTO public.horarios VALUES (23, 5, 1, '09:00:00', '13:00:00');
INSERT INTO public.horarios VALUES (24, 5, 1, '15:00:00', '19:00:00');
INSERT INTO public.horarios VALUES (25, 5, 2, '09:00:00', '13:00:00');
INSERT INTO public.horarios VALUES (26, 5, 2, '15:00:00', '19:00:00');
INSERT INTO public.horarios VALUES (27, 5, 3, '09:00:00', '13:00:00');
INSERT INTO public.horarios VALUES (28, 5, 3, '15:00:00', '19:00:00');
INSERT INTO public.horarios VALUES (29, 5, 4, '09:00:00', '13:00:00');
INSERT INTO public.horarios VALUES (30, 5, 4, '15:00:00', '19:00:00');
INSERT INTO public.horarios VALUES (31, 5, 5, '09:00:00', '13:00:00');
INSERT INTO public.horarios VALUES (32, 5, 5, '15:00:00', '19:00:00');
INSERT INTO public.horarios VALUES (33, 5, 6, '09:00:00', '13:00:00');
INSERT INTO public.horarios VALUES (45, 3, 1, '09:00:00', '13:00:00');
INSERT INTO public.horarios VALUES (46, 3, 1, '15:00:00', '19:00:00');
INSERT INTO public.horarios VALUES (47, 3, 2, '09:00:00', '13:00:00');
INSERT INTO public.horarios VALUES (48, 3, 2, '15:00:00', '19:00:00');
INSERT INTO public.horarios VALUES (49, 3, 3, '09:00:00', '13:00:00');
INSERT INTO public.horarios VALUES (50, 3, 3, '15:00:00', '19:00:00');
INSERT INTO public.horarios VALUES (51, 3, 4, '09:00:00', '13:00:00');
INSERT INTO public.horarios VALUES (52, 3, 4, '15:00:00', '19:00:00');
INSERT INTO public.horarios VALUES (53, 3, 5, '09:00:00', '13:00:00');
INSERT INTO public.horarios VALUES (54, 3, 5, '15:00:00', '19:00:00');
INSERT INTO public.horarios VALUES (55, 3, 6, '09:00:00', '13:00:00');


--
-- Data for Name: odontograma; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.odontograma VALUES (6, 36, 'caries', 'Oclusal');
INSERT INTO public.odontograma VALUES (6, 16, 'restaurado', 'Resina antigua');


--
-- Data for Name: preguntas; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.preguntas VALUES (1, '¿Cómo sé que mi cita quedó confirmada?', 'Al reservar, tu cita aparece como pendiente. Cuando recepción la revisa pasa a confirmada y lo ves en tu cuenta.');
INSERT INTO public.preguntas VALUES (2, '¿Puedo cancelar una cita?', 'Sí. Entra a «Mis citas» y cancélala antes de la hora programada; el horario queda libre para otra persona.');
INSERT INTO public.preguntas VALUES (3, '¿Qué llevo a mi primera visita?', 'Tu documento de identidad, la lista de medicinas que tomas y radiografías recientes si las tienes.');
INSERT INTO public.preguntas VALUES (4, '¿Atienden a niños?', 'Sí. Recomendamos la primera visita cuando aparece el primer diente o al cumplir un año.');


--
-- Data for Name: recordatorios; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.recordatorios VALUES (1, 3, 3, 'Revisar la radiografía de la pieza 36 antes de atender a Camila Rojas.', '2026-12-21 08:30:00', false, 2, '2026-12-21 08:00:00.884829');


--
-- Data for Name: servicios; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.servicios VALUES (2, 'Limpieza dental', 'Retiro de sarro y placa con ultrasonido, pulido y flúor.', 30, 90.00, true, 1);
INSERT INTO public.servicios VALUES (3, 'Curación con resina', 'Tratamos la caries y devolvemos la forma y el color del diente.', 60, 120.00, true, 2);
INSERT INTO public.servicios VALUES (4, 'Ortodoncia', 'Evaluación, instalación y control de brackets o alineadores.', 60, 180.00, true, 3);
INSERT INTO public.servicios VALUES (5, 'Blanqueamiento', 'Aclarado en consultorio con protección de encías.', 60, 350.00, true, 4);
INSERT INTO public.servicios VALUES (6, 'Endodoncia', 'Tratamiento de conducto para salvar un diente dañado.', 90, 380.00, true, 5);
INSERT INTO public.servicios VALUES (7, 'Extracción', 'Extracción simple con anestesia local e indicaciones de cuidado.', 60, 130.00, true, 6);
INSERT INTO public.servicios VALUES (8, 'Odontopediatría', 'Atención para niños: revisión, sellantes y prevención.', 30, 70.00, true, 7);
INSERT INTO public.servicios VALUES (1, 'Consulta y diagnóstico', 'Revisión completa, plan de tratamiento y presupuesto por escrito.', 30, 50.00, true, 0);


--
-- Data for Name: testimonios; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: usuarios; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.usuarios VALUES (1, 'Administración', 'Muelitas', NULL, 'admin@muelitas.test', NULL, '8c2386877f9834749f6d84a8a8ab9acf:5b1d2b3ab416c3377a9f9410e28b53be64b9036e9b1fd5feee44d1d69af4b0848e93ee92ab7e8509902b8973f32940808da58d6ef75f9970daa8f8d7929607b3', 'admin', true, '2026-12-21 08:00:00.884829');
INSERT INTO public.usuarios VALUES (2, 'Rosa', 'Quispe', NULL, 'secretaria@muelitas.test', NULL, '8c2386877f9834749f6d84a8a8ab9acf:5b1d2b3ab416c3377a9f9410e28b53be64b9036e9b1fd5feee44d1d69af4b0848e93ee92ab7e8509902b8973f32940808da58d6ef75f9970daa8f8d7929607b3', 'secretaria', true, '2026-12-21 08:00:00.884829');
INSERT INTO public.usuarios VALUES (3, 'Lucía', 'Paredes', NULL, 'doctor@muelitas.test', NULL, '8c2386877f9834749f6d84a8a8ab9acf:5b1d2b3ab416c3377a9f9410e28b53be64b9036e9b1fd5feee44d1d69af4b0848e93ee92ab7e8509902b8973f32940808da58d6ef75f9970daa8f8d7929607b3', 'doctor', true, '2026-12-21 08:00:00.884829');
INSERT INTO public.usuarios VALUES (4, 'Andrés', 'Salas', NULL, 'doctor2@muelitas.test', NULL, '8c2386877f9834749f6d84a8a8ab9acf:5b1d2b3ab416c3377a9f9410e28b53be64b9036e9b1fd5feee44d1d69af4b0848e93ee92ab7e8509902b8973f32940808da58d6ef75f9970daa8f8d7929607b3', 'doctor', true, '2026-12-21 08:00:00.884829');
INSERT INTO public.usuarios VALUES (5, 'Mariela', 'Torres', NULL, 'doctor3@muelitas.test', NULL, '8c2386877f9834749f6d84a8a8ab9acf:5b1d2b3ab416c3377a9f9410e28b53be64b9036e9b1fd5feee44d1d69af4b0848e93ee92ab7e8509902b8973f32940808da58d6ef75f9970daa8f8d7929607b3', 'doctor', true, '2026-12-21 08:00:00.884829');
INSERT INTO public.usuarios VALUES (6, 'Camila', 'Rojas', '70000001', 'paciente@muelitas.test', '900 000 001', '8c2386877f9834749f6d84a8a8ab9acf:5b1d2b3ab416c3377a9f9410e28b53be64b9036e9b1fd5feee44d1d69af4b0848e93ee92ab7e8509902b8973f32940808da58d6ef75f9970daa8f8d7929607b3', 'paciente', true, '2026-12-21 08:00:00.884829');
INSERT INTO public.usuarios VALUES (7, 'Jorge', 'Mendoza', '70000002', 'jorge@muelitas.test', '900 000 002', '8c2386877f9834749f6d84a8a8ab9acf:5b1d2b3ab416c3377a9f9410e28b53be64b9036e9b1fd5feee44d1d69af4b0848e93ee92ab7e8509902b8973f32940808da58d6ef75f9970daa8f8d7929607b3', 'paciente', true, '2026-12-21 08:00:00.884829');
INSERT INTO public.usuarios VALUES (8, 'Elena', 'Vargas', '70000003', 'elena@muelitas.test', '900 000 003', '8c2386877f9834749f6d84a8a8ab9acf:5b1d2b3ab416c3377a9f9410e28b53be64b9036e9b1fd5feee44d1d69af4b0848e93ee92ab7e8509902b8973f32940808da58d6ef75f9970daa8f8d7929607b3', 'paciente', true, '2026-12-21 08:00:00.884829');


--
-- Name: bloqueos_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.bloqueos_id_seq', 1, false);


--
-- Name: citas_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.citas_id_seq', 10, true);


--
-- Name: horarios_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.horarios_id_seq', 55, true);


--
-- Name: preguntas_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.preguntas_id_seq', 4, true);


--
-- Name: recordatorios_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.recordatorios_id_seq', 2, true);


--
-- Name: servicios_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.servicios_id_seq', 8, true);


--
-- Name: testimonios_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.testimonios_id_seq', 1, false);


--
-- Name: usuarios_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.usuarios_id_seq', 8, true);


--
-- Name: bloqueos bloqueos_doctor_id_fecha_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bloqueos
    ADD CONSTRAINT bloqueos_doctor_id_fecha_key UNIQUE (doctor_id, fecha);


--
-- Name: bloqueos bloqueos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bloqueos
    ADD CONSTRAINT bloqueos_pkey PRIMARY KEY (id);


--
-- Name: citas citas_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.citas
    ADD CONSTRAINT citas_pkey PRIMARY KEY (id);


--
-- Name: citas citas_sin_cruce; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.citas
    ADD CONSTRAINT citas_sin_cruce EXCLUDE USING gist (doctor_id WITH =, tsrange((fecha + inicio), (fecha + fin)) WITH &&) WHERE ((estado <> 'cancelada'::text));


--
-- Name: configuracion configuracion_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.configuracion
    ADD CONSTRAINT configuracion_pkey PRIMARY KEY (clave);


--
-- Name: doctores doctores_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.doctores
    ADD CONSTRAINT doctores_pkey PRIMARY KEY (usuario_id);


--
-- Name: horarios horarios_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.horarios
    ADD CONSTRAINT horarios_pkey PRIMARY KEY (id);


--
-- Name: odontograma odontograma_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.odontograma
    ADD CONSTRAINT odontograma_pkey PRIMARY KEY (paciente_id, pieza);


--
-- Name: preguntas preguntas_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.preguntas
    ADD CONSTRAINT preguntas_pkey PRIMARY KEY (id);


--
-- Name: recordatorios recordatorios_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.recordatorios
    ADD CONSTRAINT recordatorios_pkey PRIMARY KEY (id);


--
-- Name: servicios servicios_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.servicios
    ADD CONSTRAINT servicios_pkey PRIMARY KEY (id);


--
-- Name: sesiones sesiones_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sesiones
    ADD CONSTRAINT sesiones_pkey PRIMARY KEY (token_hash);


--
-- Name: testimonios testimonios_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.testimonios
    ADD CONSTRAINT testimonios_pkey PRIMARY KEY (id);


--
-- Name: usuarios usuarios_documento_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuarios
    ADD CONSTRAINT usuarios_documento_key UNIQUE (documento);


--
-- Name: usuarios usuarios_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuarios
    ADD CONSTRAINT usuarios_email_key UNIQUE (email);


--
-- Name: usuarios usuarios_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuarios
    ADD CONSTRAINT usuarios_pkey PRIMARY KEY (id);


--
-- Name: citas_fecha; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX citas_fecha ON public.citas USING btree (fecha, doctor_id);


--
-- Name: citas_paciente; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX citas_paciente ON public.citas USING btree (paciente_id);


--
-- Name: recordatorios_doctor; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX recordatorios_doctor ON public.recordatorios USING btree (doctor_id, visto, recordar_en);


--
-- Name: bloqueos bloqueos_doctor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bloqueos
    ADD CONSTRAINT bloqueos_doctor_id_fkey FOREIGN KEY (doctor_id) REFERENCES public.doctores(usuario_id) ON DELETE CASCADE;


--
-- Name: citas citas_creado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.citas
    ADD CONSTRAINT citas_creado_por_fkey FOREIGN KEY (creado_por) REFERENCES public.usuarios(id);


--
-- Name: citas citas_doctor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.citas
    ADD CONSTRAINT citas_doctor_id_fkey FOREIGN KEY (doctor_id) REFERENCES public.doctores(usuario_id);


--
-- Name: citas citas_paciente_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.citas
    ADD CONSTRAINT citas_paciente_id_fkey FOREIGN KEY (paciente_id) REFERENCES public.usuarios(id);


--
-- Name: citas citas_servicio_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.citas
    ADD CONSTRAINT citas_servicio_id_fkey FOREIGN KEY (servicio_id) REFERENCES public.servicios(id);


--
-- Name: doctores doctores_usuario_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.doctores
    ADD CONSTRAINT doctores_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES public.usuarios(id) ON DELETE CASCADE;


--
-- Name: horarios horarios_doctor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.horarios
    ADD CONSTRAINT horarios_doctor_id_fkey FOREIGN KEY (doctor_id) REFERENCES public.doctores(usuario_id) ON DELETE CASCADE;


--
-- Name: odontograma odontograma_paciente_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.odontograma
    ADD CONSTRAINT odontograma_paciente_id_fkey FOREIGN KEY (paciente_id) REFERENCES public.usuarios(id) ON DELETE CASCADE;


--
-- Name: recordatorios recordatorios_cita_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.recordatorios
    ADD CONSTRAINT recordatorios_cita_id_fkey FOREIGN KEY (cita_id) REFERENCES public.citas(id) ON DELETE CASCADE;


--
-- Name: recordatorios recordatorios_creado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.recordatorios
    ADD CONSTRAINT recordatorios_creado_por_fkey FOREIGN KEY (creado_por) REFERENCES public.usuarios(id);


--
-- Name: recordatorios recordatorios_doctor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.recordatorios
    ADD CONSTRAINT recordatorios_doctor_id_fkey FOREIGN KEY (doctor_id) REFERENCES public.doctores(usuario_id) ON DELETE CASCADE;


--
-- Name: sesiones sesiones_usuario_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sesiones
    ADD CONSTRAINT sesiones_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES public.usuarios(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--


