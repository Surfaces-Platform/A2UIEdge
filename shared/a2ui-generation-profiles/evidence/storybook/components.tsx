import type { ReactNode } from 'react';

export type ButtonProps = {
  label: string;
  variant?: 'primary' | 'secondary' | 'ghost';
  disabled?: boolean;
  onPress?: () => void;
};

export function Button({ label, variant = 'secondary', disabled = false, onPress }: ButtonProps) {
  return (
    <button
      type="button"
      data-variant={variant}
      disabled={disabled}
      onClick={onPress}
      style={{
        border: '1px solid #171717',
        background: variant === 'primary' ? '#171717' : '#ffffff',
        color: variant === 'primary' ? '#ffffff' : '#171717',
        padding: '8px 12px',
        font: 'inherit',
      }}
    >
      {label}
    </button>
  );
}

export type CardProps = {
  title: string;
  subtitle?: string;
  children?: ReactNode;
};

export function Card({ title, subtitle, children }: CardProps) {
  return (
    <section style={{ border: '1px solid #d4d4d4', padding: 16, background: '#ffffff' }}>
      <h3 style={{ margin: 0 }}>{title}</h3>
      {subtitle ? <p style={{ margin: '4px 0 12px', color: '#525252' }}>{subtitle}</p> : null}
      {children}
    </section>
  );
}

export type TextFieldProps = {
  label: string;
  value?: string;
  placeholder?: string;
  state?: 'default' | 'error' | 'disabled';
};

export function TextField({ label, value, placeholder, state = 'default' }: TextFieldProps) {
  return (
    <label style={{ display: 'grid', gap: 4, color: state === 'disabled' ? '#737373' : '#171717' }}>
      <span>{label}</span>
      <input
        value={value ?? ''}
        placeholder={placeholder}
        disabled={state === 'disabled'}
        readOnly
        aria-invalid={state === 'error' || undefined}
        style={{
          border: `1px solid ${state === 'error' ? '#171717' : '#a3a3a3'}`,
          padding: 8,
          font: 'inherit',
        }}
      />
    </label>
  );
}

export type Tab = {
  id: string;
  label: string;
  content: ReactNode;
};

export type TabsProps = {
  tabs: Tab[];
  activeId: string;
};

export function Tabs({ tabs, activeId }: TabsProps) {
  const activeTab = tabs.find((tab) => tab.id === activeId) ?? tabs[0];

  return (
    <div>
      <div role="tablist" style={{ display: 'flex', gap: 4, borderBottom: '1px solid #d4d4d4' }}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={tab.id === activeTab.id}
            style={{
              border: 0,
              borderBottom: tab.id === activeTab.id ? '2px solid #171717' : '2px solid transparent',
              background: 'transparent',
              padding: '8px 10px',
              font: 'inherit',
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" style={{ paddingTop: 12 }}>
        {activeTab.content}
      </div>
    </div>
  );
}

export type DataTableColumn = {
  key: string;
  header: string;
};

export type DataTableProps = {
  columns: DataTableColumn[];
  rows: Array<Record<string, string | number | boolean | null>>;
  density?: 'compact' | 'comfortable';
};

export function DataTable({ columns, rows, density = 'comfortable' }: DataTableProps) {
  return (
    <table style={{ borderCollapse: 'collapse', width: '100%' }}>
      <thead>
        <tr>
          {columns.map((column) => (
            <th key={column.key} scope="col" style={{ borderBottom: '1px solid #a3a3a3', padding: 8, textAlign: 'left' }}>
              {column.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, rowIndex) => (
          <tr key={rowIndex}>
            {columns.map((column) => (
              <td key={column.key} style={{ borderBottom: '1px solid #e5e5e5', padding: density === 'compact' ? 4 : 8 }}>
                {String(row[column.key] ?? '')}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
