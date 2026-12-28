export function PhoneField({ phone }: { phone?: string }) {
  return (
    <label>
      Mobile number
      <span className="phone-field">
        <span aria-hidden="true">
          <svg aria-hidden="true" viewBox="0 0 30 20" width="24" height="16">
            <path fill="var(--flag-saffron)" d="M0 0h30v7H0z" />
            <path fill="var(--flag-white)" d="M0 7h30v6H0z" />
            <path fill="var(--flag-green)" d="M0 13h30v7H0z" />
            <circle cx="15" cy="10" r="2.5" fill="none" stroke="var(--flag-navy)" />
            <path stroke="var(--flag-navy)" d="M15 8v4m-2-2h4" />
          </svg>
          +91
        </span>
        <input
          name="phone"
          aria-label="Mobile number"
          autoComplete="tel-national"
          type="tel"
          inputMode="numeric"
          pattern="[6-9][0-9]{9}"
          title="Enter exactly 10 digits starting with 6, 7, 8 or 9"
          placeholder="10-digit number"
          defaultValue={phone?.slice(-10)}
          onInput={(e) => {
            e.currentTarget.value = e.currentTarget.value.replace(/\D/g, '');
          }}
          maxLength={10}
          required
        />
      </span>
    </label>
  );
}
