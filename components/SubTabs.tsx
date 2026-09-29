'use client';

import { useState } from 'react';
import { Badge, Fab, IconButton, ListItemIcon, ListItemText, Menu, MenuItem, Stack, ToggleButton, ToggleButtonGroup } from '@mui/material';
import FilterListRoundedIcon from '@mui/icons-material/FilterListRounded';
import { AddIcon, CheckIcon } from '@/components/Icons';
import AddTripDialog from './AddTripDialog';

interface SubTabsProps {
  value: number;
  onChange: (event: React.MouseEvent<HTMLElement>, newValue: number) => void;
  accountId: string;
  onTripCreated?: (trip: any) => void;
  typeFilter: 'all' | 'personal' | 'work';
  onTypeFilterChange: (value: 'all' | 'personal' | 'work') => void;
}

export default function SubTabs({ value, onChange, accountId, onTripCreated, typeFilter, onTypeFilterChange }: SubTabsProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [filterAnchor, setFilterAnchor] = useState<HTMLElement | null>(null);

  return (
    <>
    <Stack spacing={1.5} sx={{ mb: { xs: 2.5, sm: 4 } }}>
      <ToggleButtonGroup
        value={value}
        exclusive
        onChange={(_, newValue) => newValue !== null && onChange(_, newValue)}
        aria-label="trip switcher"
        sx={{
          width: { xs: '100%', sm: 'fit-content' },
          '& .MuiToggleButton-root': {
            flex: { xs: 1, sm: 'initial' },
            minWidth: { sm: 120 },
            textTransform: 'none',
            fontWeight: 600,
            px: { xs: 0.75, sm: 3 },
            py: { xs: 0.75, sm: 1 },
            borderColor: 'divider',
            fontSize: { xs: '0.75rem', sm: '1rem' },
            whiteSpace: 'nowrap',
            '&.Mui-selected': {
              bgcolor: 'primary.main',
              color: 'primary.contrastText',
              '&:hover': { bgcolor: 'primary.main' },
            },
          },
        }}
      >
        <ToggleButton value={0}>Upcoming</ToggleButton>
        <ToggleButton value={1}>Active</ToggleButton>
        <ToggleButton value={2}>Past</ToggleButton>
        <ToggleButton value={3}>Uncategorized</ToggleButton>
      </ToggleButtonGroup>

      <Stack direction="row" justifyContent="flex-end" alignItems="center">
        <Badge color="primary" variant="dot" invisible={typeFilter === 'all'}>
          <IconButton
            aria-label={`Filter trips by type. Current filter: ${typeFilter}`}
            aria-controls={filterAnchor ? 'trip-type-filter-menu' : undefined}
            aria-haspopup="true"
            aria-expanded={filterAnchor ? 'true' : undefined}
            onClick={(event) => setFilterAnchor(event.currentTarget)}
            sx={{ border: 1, borderColor: 'divider', bgcolor: 'background.paper' }}
          >
            <FilterListRoundedIcon />
          </IconButton>
        </Badge>
        <Menu
          id="trip-type-filter-menu"
          anchorEl={filterAnchor}
          open={Boolean(filterAnchor)}
          onClose={() => setFilterAnchor(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        >
          {(['all', 'personal', 'work'] as const).map((option) => (
            <MenuItem
              key={option}
              selected={typeFilter === option}
              onClick={() => {
                onTypeFilterChange(option);
                setFilterAnchor(null);
              }}
            >
              <ListItemIcon>{typeFilter === option ? <CheckIcon fontSize="small" /> : null}</ListItemIcon>
              <ListItemText>{option.charAt(0).toUpperCase() + option.slice(1)}</ListItemText>
            </MenuItem>
          ))}
        </Menu>
      </Stack>
    </Stack>

    <Fab
      color="primary"
      aria-label="Add trip"
      onClick={() => setDialogOpen(true)}
      sx={{ position: 'fixed', right: { xs: 20, sm: 32 }, bottom: { xs: 20, sm: 32 }, zIndex: 1200 }}
    >
      <AddIcon />
    </Fab>

    <AddTripDialog
      open={dialogOpen}
      onClose={() => setDialogOpen(false)}
      accountId={accountId}
      onTripCreated={onTripCreated}
    />
    </>
  );
}
