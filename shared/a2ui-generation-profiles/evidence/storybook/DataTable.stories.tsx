import type { ComponentProps, ReactElement } from 'react';
import { DataTable } from './components';

type Story = {
  args: ComponentProps<typeof DataTable>;
  render: (args: ComponentProps<typeof DataTable>) => ReactElement;
};

export default {
  title: 'Constraints/DataTable',
  component: DataTable,
  tags: ['autodocs'],
  parameters: {
    a2ui: { name: 'DataTable', primitiveId: 'data.table', category: 'data-display', status: 'supported', order: 50 },
    usage: 'Use for dense comparison data with explicit column definitions.',
  },
};

export const ComponentInventory: Story = {
  args: {
    density: 'compact',
    columns: [
      { key: 'component', header: 'Component' },
      { key: 'status', header: 'Status' },
    ],
    rows: [
      { component: 'Button', status: 'supported' },
      { component: 'DataTable', status: 'supported' },
    ],
  },
  render: (args) => <DataTable {...args} />,
};
