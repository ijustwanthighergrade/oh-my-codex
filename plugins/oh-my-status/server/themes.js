'use strict';
// Colour themes for oh-my-status.
// Ported from oh-my-claude plugins/oh-my-status/themes/*.sh
// (https://github.com/sw-willie-wu/oh-my-claude, MIT License,
// Copyright (c) 2026 sw-willie-wu and oh-my-claude contributors).
// The ANSI truecolor triples were converted to #RRGGBB.

const THEMES = {
  catppuccin: {
    label: 'Catppuccin Mocha',
    primary: '#8AADF4', secondary: '#F5BDE6', accent: '#B7BDF8',
    green: '#A6E3A1', yellow: '#F9E2AF', red: '#F38BA8',
    text: '#CDD6F4', subtext: '#9399B2', surface: '#45475A',
  },
  dracula: {
    label: 'Dracula',
    primary: '#BD93F9', secondary: '#FF79C6', accent: '#8BE9FD',
    green: '#50FA7B', yellow: '#F1FA8C', red: '#FF5555',
    text: '#F8F8F2', subtext: '#6272A4', surface: '#44475A',
  },
  gruvbox: {
    label: 'Gruvbox Dark',
    primary: '#83A598', secondary: '#D3869B', accent: '#FE8019',
    green: '#B8BB26', yellow: '#FABD2F', red: '#FB4934',
    text: '#EBDBB2', subtext: '#A89984', surface: '#504945',
  },
  mygo: {
    label: 'BanG Dream! MyGO!!!!!',
    primary: '#3388BB', secondary: '#FF8899', accent: '#77BBDD',
    green: '#77DD77', yellow: '#FFBB12', red: '#FF5566',
    text: '#E0E0EE', subtext: '#7777AA', surface: '#3D3D5C',
  },
  nord: {
    label: 'Nord',
    primary: '#88C0D0', secondary: '#81A1C1', accent: '#8FBCBB',
    green: '#A3BE8C', yellow: '#EBCB8B', red: '#BF616A',
    text: '#ECEFF4', subtext: '#D8DEE9', surface: '#434C5E',
  },
  onedark: {
    label: 'One Dark',
    primary: '#61AFEF', secondary: '#C678DD', accent: '#56B6C2',
    green: '#98C379', yellow: '#E5C07B', red: '#E06C75',
    text: '#ABB2BF', subtext: '#5C6370', surface: '#323741',
  },
  rosepine: {
    label: 'Rose Pine',
    primary: '#9CCFD8', secondary: '#EBBCBA', accent: '#C4A7E7',
    green: '#9CCFD8', yellow: '#F6C177', red: '#EB6F92',
    text: '#E0DEF4', subtext: '#908CAA', surface: '#26233A',
  },
  solarized: {
    label: 'Solarized Dark',
    primary: '#268BD2', secondary: '#6C71C4', accent: '#2AA198',
    green: '#859900', yellow: '#B58900', red: '#DC322F',
    text: '#839496', subtext: '#586E75', surface: '#073642',
  },
  tokyonight: {
    label: 'Tokyo Night',
    primary: '#7AA2F7', secondary: '#BB9AF7', accent: '#7DCFFF',
    green: '#9ECE6A', yellow: '#E0AF68', red: '#F7768E',
    text: '#C0CAF5', subtext: '#90A0CD', surface: '#343B58',
  },
};

const THEME_NAMES = Object.keys(THEMES);

module.exports = { THEMES, THEME_NAMES };
