/**
 * Igazságos időzítés gyenge Wi-Fin (Reaktor). A telefon a saját órája szerint küldi a gombnyomás idejét,
 * a szerver átszámolja a sajátjára. A javítás felső korláttal él, így óraállítással sem lehet csalni.
 */
export class ClockSync {
  private samples: { offset: number; rtt: number }[] = [];
  constructor(private readonly keep = 20) {}

  /** Szerver küldte `sent`-kor, a telefon órája `phone`, a válasz `received`-kor ért vissza. */
  add(sent: number, phone: number, received: number): void {
    const rtt = received - sent;
    if (!Number.isFinite(phone) || !(rtt >= 0) || rtt > 2000) return;
    this.samples.push({ rtt, offset: phone - (sent + rtt / 2) });
    if (this.samples.length > this.keep) this.samples.shift();
  }
  get ready(): boolean { return this.samples.length > 0; }

  /** A legkisebb késésű mérés a legpontosabb. */
  get offset(): number {
    if (!this.samples.length) return 0;
    return this.samples.reduce((a, b) => (b.rtt < a.rtt ? b : a)).offset;
  }

  /** Mikor történt valójában, szerveridőben. Sosem a jövőben, és legfeljebb `cap` ms-mal korábban. */
  happenedAt(phoneTime: number, arrived: number, cap = 100): number {
    if (!this.ready || !Number.isFinite(phoneTime)) return arrived;
    return Math.min(arrived, Math.max(arrived - cap, phoneTime - this.offset));
  }
}
