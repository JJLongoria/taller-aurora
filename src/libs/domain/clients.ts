import { ClientKind, ClientSource, IBirthday, IClient } from 'src/libs/types/client.interface';
import { IOrder } from 'src/libs/types/order.interface';
import { calendarDay, DateLike } from './dates';
import { roundMoney, toNumber } from './numbers';
import { isPendingOrder } from './summary';

export const CLIENT_KINDS: readonly { value: ClientKind; label: string }[] = [
  { value: 'person', label: 'Particular' },
  { value: 'shop', label: 'Tienda o empresa' },
];

export const CLIENT_SOURCES: readonly { value: ClientSource; label: string }[] = [
  { value: 'instagram', label: 'Por Instagram' },
  { value: 'facebook', label: 'Por Facebook' },
  { value: 'fair', label: 'En una feria o un mercadillo' },
  { value: 'shop', label: 'En una tienda donde vendes' },
  { value: 'word-of-mouth', label: 'Se lo dijo alguien' },
  { value: 'internet', label: 'Por internet (web, Etsy, Wallapop...)' },
  { value: 'family', label: 'Es familia o amiga' },
  { value: 'other', label: 'De otra manera' },
];

export const MONTH_NAMES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** «Cumpleaños» del inicio: los de hoy y los de los próximos días. */
export const UPCOMING_BIRTHDAY_DAYS = 7;

const MS_PER_DAY = 86_400_000;

/** Los días que puede tener un cumpleaños en ese mes (1 = enero): febrero, 29. */
export function daysInMonth(month: number): number {
  if (month === 2) return 29;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

export function isValidBirthday(birthday: Partial<IBirthday> | null | undefined): birthday is IBirthday {
  const { day, month } = birthday ?? {};
  return Number.isInteger(month) && month! >= 1 && month! <= 12
    && Number.isInteger(day) && day! >= 1 && day! <= daysInMonth(month!);
}

/** «24 de diciembre». */
export function formatBirthday(birthday: IBirthday | null | undefined): string {
  return isValidBirthday(birthday) ? `${birthday.day} de ${MONTH_NAMES[birthday.month - 1]}` : '';
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Día del calendario (como `calendarDay`) en que cae el cumpleaños ese año. El 29 de febrero, el 28 si el año no es bisiesto. */
function birthdayIn(year: number, birthday: IBirthday): number {
  const day = birthday.month === 2 && birthday.day === 29 && !isLeapYear(year) ? 28 : birthday.day;
  return Date.UTC(year, birthday.month - 1, day) / MS_PER_DAY;
}

/** Días que faltan para su próximo cumpleaños: 0 si es hoy. */
export function daysUntilBirthday(birthday: IBirthday | null | undefined, today: DateLike): number | undefined {
  const todayDay = calendarDay(today);
  if (!isValidBirthday(birthday) || todayDay === undefined) {
    return undefined;
  }
  const year = new Date(todayDay * MS_PER_DAY).getUTCFullYear();
  const thisYear = birthdayIn(year, birthday);
  return (thisYear >= todayDay ? thisYear : birthdayIn(year + 1, birthday)) - todayDay;
}

export interface UpcomingBirthday {
  client: IClient;
  /** 0 hoy, 1 mañana... */
  days: number;
}

/** Los clientes que cumplen años de hoy a dentro de `days` días, el más cercano primero. */
export function upcomingBirthdays(clients: readonly IClient[], today: DateLike, days = UPCOMING_BIRTHDAY_DAYS): UpcomingBirthday[] {
  return clients
    .map((client) => ({ client, days: daysUntilBirthday(client.birthday, today) }))
    .filter((upcoming): upcoming is UpcomingBirthday => upcoming.days !== undefined && upcoming.days <= days)
    .sort((a, b) => a.days - b.days || a.client.name.localeCompare(b.client.name));
}

const INSTAGRAM_USER = /^[A-Za-z0-9._]{1,30}$/;
const INSTAGRAM_LINK = /^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([^/?#]+)/i;

/**
 * El usuario de Instagram de lo que se escriba: «@taller.aurora», «taller.aurora» o el enlace a su perfil.
 * `undefined` si está vacío o no es un usuario de Instagram.
 */
export function instagramUser(text: string | null | undefined): string | undefined {
  let value = (text ?? '').trim();
  value = INSTAGRAM_LINK.exec(value)?.[1] ?? value;
  value = value.replace(/^@/, '');
  return INSTAGRAM_USER.test(value) ? value : undefined;
}

export function instagramUrl(user: string): string {
  return `https://www.instagram.com/${encodeURIComponent(user)}/`;
}

/** El NIF o CIF como se escribe en una factura: en mayúsculas, sin espacios, puntos ni guiones. */
export function normalizeTaxId(text: string | null | undefined): string | undefined {
  return (text ?? '').replace(/[\s.-]/g, '').toUpperCase() || undefined;
}

/** Las provincias por los dos primeros números del código postal (01 a 52). */
const PROVINCES = [
  'Álava', 'Albacete', 'Alicante', 'Almería', 'Ávila', 'Badajoz', 'Baleares', 'Barcelona', 'Burgos', 'Cáceres',
  'Cádiz', 'Castellón', 'Ciudad Real', 'Córdoba', 'A Coruña', 'Cuenca', 'Girona', 'Granada', 'Guadalajara', 'Gipuzkoa',
  'Huelva', 'Huesca', 'Jaén', 'León', 'Lleida', 'La Rioja', 'Lugo', 'Madrid', 'Málaga', 'Murcia',
  'Navarra', 'Ourense', 'Asturias', 'Palencia', 'Las Palmas', 'Pontevedra', 'Salamanca', 'Santa Cruz de Tenerife', 'Cantabria', 'Segovia',
  'Sevilla', 'Soria', 'Tarragona', 'Teruel', 'Toledo', 'Valencia', 'Valladolid', 'Bizkaia', 'Zamora', 'Zaragoza',
  'Ceuta', 'Melilla',
];

/** La provincia de un código postal de España («41001» → Sevilla). `undefined` si no es un código postal español. */
export function provinceFromPostalCode(code: string | null | undefined): string | undefined {
  const match = /^(\d{2})\d{3}$/.exec((code ?? '').trim());
  return match ? PROVINCES[Number(match[1]) - 1] : undefined;
}

/** Por lo que se busca un cliente en la lista: también por su teléfono escrito sin espacios (U25). */
export function clientSearchText(client: IClient): (string | undefined)[] {
  const digits = (phone?: string) => phone?.replace(/\D/g, '');
  return [
    client.name, client.alias, client.phone, digits(client.phone), client.otherPhone, digits(client.otherPhone),
    client.email, client.instagram, client.city, client.province, client.postalCode, client.taxId,
  ];
}

export interface ClientOrdersSummary {
  count: number;
  /** Ni entregados ni cobrados. */
  pending: number;
  /** Lo cobrado por sus encargos (las ventas no llevan cliente). */
  paidTotal: number;
  /** El encargo apuntado más tarde (el de número más alto). */
  last?: IOrder;
}

/** Cuántos encargos te ha hecho una clienta, cuánto te ha pagado y cuál fue el último. Recibe solo los suyos. */
export function clientOrdersSummary(orders: readonly IOrder[]): ClientOrdersSummary {
  const paid = orders.filter((order) => order.paid);
  return {
    count: orders.length,
    pending: orders.filter(isPendingOrder).length,
    paidTotal: roundMoney(paid.reduce((total, order) => total + toNumber(order.paidment), 0)),
    last: orders.reduce<IOrder | undefined>((last, order) => !last || toNumber(order.number) >= toNumber(last.number) ? order : last, undefined),
  };
}
