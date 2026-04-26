import type { ComponentProps, ReactElement } from 'react';
import { TextField } from './components';

type Story = {
  args: ComponentProps<typeof TextField>;
  render: (args: ComponentProps<typeof TextField>) => ReactElement;
};

export default {
  title: 'Constraints/TextField',
  component: TextField,
  tags: ['autodocs'],
  parameters: {
    a2ui: { name: 'TextField', primitiveId: 'input.text', category: 'primitive', status: 'supported', order: 30 },
    a11y: { labels: 'Every field requires a visible label.' },
  },
};

export const Default: Story = {
  args: { label: 'Owner', value: 'Platform team' },
  render: (args) => <TextField {...args} />,
};

export const Error: Story = {
  args: { label: 'Catalog ID', value: '', state: 'error', placeholder: 'catalog-id' },
  render: (args) => <TextField {...args} />,
};
