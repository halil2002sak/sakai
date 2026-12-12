// tema.rs - siyah/gri palet + stil yardimcilari (v3: golgeli, yumusak, kontrastli)
use iced::widget::{button, container, scrollable, text_editor, text_input};
use iced::{Background, Border, Color, Shadow, Theme, Vector};

// yuzeyler
pub const BG: Color = Color::from_rgb(9.0 / 255.0, 9.0 / 255.0, 11.0 / 255.0);
pub const BG2: Color = Color::from_rgb(12.0 / 255.0, 12.0 / 255.0, 14.0 / 255.0);
pub const SIDEBAR: Color = Color::from_rgb(11.0 / 255.0, 11.0 / 255.0, 13.0 / 255.0);
pub const PANEL: Color = Color::from_rgb(17.0 / 255.0, 17.0 / 255.0, 21.0 / 255.0);
pub const PANEL2: Color = Color::from_rgb(22.0 / 255.0, 22.0 / 255.0, 27.0 / 255.0);
pub const PANEL3: Color = Color::from_rgb(29.0 / 255.0, 29.0 / 255.0, 35.0 / 255.0);
pub const HOVER: Color = Color::from_rgb(24.0 / 255.0, 24.0 / 255.0, 29.0 / 255.0);
pub const SECILI: Color = Color::from_rgb(33.0 / 255.0, 33.0 / 255.0, 40.0 / 255.0);

// cizgiler
pub const LINE: Color = Color::from_rgb(32.0 / 255.0, 32.0 / 255.0, 39.0 / 255.0);
pub const LINE2: Color = Color::from_rgb(51.0 / 255.0, 51.0 / 255.0, 61.0 / 255.0);

// yazi
pub const TEXT: Color = Color::from_rgb(240.0 / 255.0, 240.0 / 255.0, 243.0 / 255.0);
pub const MUTED: Color = Color::from_rgb(160.0 / 255.0, 160.0 / 255.0, 170.0 / 255.0);
pub const FAINT: Color = Color::from_rgb(110.0 / 255.0, 110.0 / 255.0, 120.0 / 255.0);
pub const ACCENT: Color = Color::from_rgb(230.0 / 255.0, 230.0 / 255.0, 236.0 / 255.0);
pub const ACCENT_SOFT: Color = Color::from_rgb(48.0 / 255.0, 48.0 / 255.0, 58.0 / 255.0);

// durum
pub const OK: Color = Color::from_rgb(111.0 / 255.0, 208.0 / 255.0, 140.0 / 255.0);
pub const BAD: Color = Color::from_rgb(255.0 / 255.0, 123.0 / 255.0, 114.0 / 255.0);
pub const WARN: Color = Color::from_rgb(227.0 / 255.0, 179.0 / 255.0, 65.0 / 255.0);
pub const OK_BG: Color = Color::from_rgb(18.0 / 255.0, 36.0 / 255.0, 26.0 / 255.0);
pub const BAD_BG: Color = Color::from_rgb(36.0 / 255.0, 19.0 / 255.0, 21.0 / 255.0);

pub fn tema() -> Theme {
    Theme::custom(
        "sakai".to_string(),
        iced::theme::Palette {
            background: BG,
            text: TEXT,
            primary: ACCENT,
            success: OK,
            danger: BAD,
        },
    )
}

fn yumusak_golge() -> Shadow {
    Shadow {
        color: Color::from_rgba(0.0, 0.0, 0.0, 0.55),
        offset: Vector::new(0.0, 2.0),
        blur_radius: 14.0,
    }
}

/// ana kart: cercevesiz, golgeli, 12px kose
pub fn kart() -> container::Style {
    container::Style {
        background: Some(Background::Color(PANEL)),
        border: Border {
            color: Color::from_rgba(1.0, 1.0, 1.0, 0.035),
            width: 1.0,
            radius: 12.0.into(),
        },
        text_color: None,
        shadow: yumusak_golge(),
    }
}

/// ic kart / vurgulu alan
pub fn vurgulu_kart() -> container::Style {
    container::Style {
        background: Some(Background::Color(PANEL2)),
        border: Border {
            color: LINE,
            width: 1.0,
            radius: 12.0.into(),
        },
        text_color: None,
        shadow: Shadow::default(),
    }
}

/// yan panel
pub fn yan_panel() -> container::Style {
    container::Style {
        background: Some(Background::Color(SIDEBAR)),
        border: Border {
            color: LINE,
            width: 1.0,
            radius: 0.0.into(),
        },
        text_color: None,
        shadow: Shadow::default(),
    }
}

/// ust bar / durum cubugu
pub fn serit() -> container::Style {
    container::Style {
        background: Some(Background::Color(BG2)),
        border: Border {
            color: LINE,
            width: 1.0,
            radius: 0.0.into(),
        },
        text_color: None,
        shadow: Shadow::default(),
    }
}

pub fn ayrac() -> container::Style {
    container::Style {
        background: Some(Background::Color(LINE)),
        border: Border::default(),
        text_color: None,
        shadow: Shadow::default(),
    }
}

pub fn zemin() -> container::Style {
    container::Style {
        background: Some(Background::Color(BG)),
        border: Border::default(),
        text_color: None,
        shadow: Shadow::default(),
    }
}

// --- dugmeler ---

pub fn dugme(_t: &Theme, durum: button::Status) -> button::Style {
    let (bg, kenar, renk) = match durum {
        button::Status::Hovered => (PANEL3, LINE2, TEXT),
        button::Status::Pressed => (SECILI, LINE2, TEXT),
        button::Status::Disabled => (PANEL, LINE, FAINT),
        _ => (PANEL2, LINE, TEXT),
    };
    button::Style {
        background: Some(Background::Color(bg)),
        text_color: renk,
        border: Border {
            color: kenar,
            width: 1.0,
            radius: 9.0.into(),
        },
        shadow: Shadow::default(),
    }
}

pub fn birincil(_t: &Theme, durum: button::Status) -> button::Style {
    let (bg, renk) = match durum {
        button::Status::Hovered => (
            Color::from_rgb(255.0 / 255.0, 255.0 / 255.0, 255.0 / 255.0),
            Color::from_rgb(12.0 / 255.0, 12.0 / 255.0, 14.0 / 255.0),
        ),
        button::Status::Pressed => (
            Color::from_rgb(198.0 / 255.0, 198.0 / 255.0, 208.0 / 255.0),
            Color::from_rgb(12.0 / 255.0, 12.0 / 255.0, 14.0 / 255.0),
        ),
        button::Status::Disabled => (PANEL3, FAINT),
        _ => (ACCENT, Color::from_rgb(12.0 / 255.0, 12.0 / 255.0, 14.0 / 255.0)),
    };
    button::Style {
        background: Some(Background::Color(bg)),
        text_color: renk,
        border: Border {
            color: Color::TRANSPARENT,
            width: 0.0,
            radius: 9.0.into(),
        },
        shadow: Shadow::default(),
    }
}

pub fn tehlike(_t: &Theme, durum: button::Status) -> button::Style {
    let (bg, kenar, renk) = match durum {
        button::Status::Hovered => (BAD_BG, BAD, BAD),
        button::Status::Pressed => (BAD_BG, BAD, BAD),
        button::Status::Disabled => (PANEL, LINE, FAINT),
        _ => (PANEL2, LINE, MUTED),
    };
    button::Style {
        background: Some(Background::Color(bg)),
        text_color: renk,
        border: Border {
            color: kenar,
            width: 1.0,
            radius: 9.0.into(),
        },
        shadow: Shadow::default(),
    }
}

/// sekme seridi ogesi
pub fn sekme(secili: bool) -> impl Fn(&Theme, button::Status) -> button::Style {
    move |_t, durum| {
        let bg = if secili {
            PANEL3
        } else {
            match durum {
                button::Status::Hovered => HOVER,
                _ => Color::TRANSPARENT,
            }
        };
        button::Style {
            background: Some(Background::Color(bg)),
            text_color: if secili { TEXT } else { MUTED },
            border: Border {
                color: if secili { LINE2 } else { Color::TRANSPARENT },
                width: 1.0,
                radius: 8.0.into(),
            },
            shadow: Shadow::default(),
        }
    }
}

/// yan menu ogesi
pub fn yan_oge(secili: bool) -> impl Fn(&Theme, button::Status) -> button::Style {
    move |_t, durum| {
        let bg = if secili {
            SECILI
        } else {
            match durum {
                button::Status::Hovered => HOVER,
                button::Status::Pressed => SECILI,
                _ => Color::TRANSPARENT,
            }
        };
        button::Style {
            background: Some(Background::Color(bg)),
            text_color: if secili { TEXT } else { MUTED },
            border: Border {
                color: Color::TRANSPARENT,
                width: 0.0,
                radius: 8.0.into(),
            },
            shadow: Shadow::default(),
        }
    }
}

/// liste satiri
pub fn satir_dugme(_t: &Theme, durum: button::Status) -> button::Style {
    let bg = match durum {
        button::Status::Hovered => HOVER,
        button::Status::Pressed => SECILI,
        _ => Color::TRANSPARENT,
    };
    button::Style {
        background: Some(Background::Color(bg)),
        text_color: TEXT,
        border: Border {
            color: Color::TRANSPARENT,
            width: 0.0,
            radius: 8.0.into(),
        },
        shadow: Shadow::default(),
    }
}

pub fn sade_dugme(_t: &Theme, durum: button::Status) -> button::Style {
    let bg = match durum {
        button::Status::Hovered => PANEL3,
        button::Status::Pressed => SECILI,
        _ => Color::TRANSPARENT,
    };
    button::Style {
        background: Some(Background::Color(bg)),
        text_color: MUTED,
        border: Border {
            color: Color::TRANSPARENT,
            width: 0.0,
            radius: 7.0.into(),
        },
        shadow: Shadow::default(),
    }
}

// --- girdiler ---

pub fn girdi(_t: &Theme, durum: text_input::Status) -> text_input::Style {
    let kenar = match durum {
        text_input::Status::Focused { .. } => LINE2,
        text_input::Status::Hovered => LINE2,
        _ => LINE,
    };
    text_input::Style {
        background: Background::Color(PANEL2),
        border: Border {
            color: kenar,
            width: 1.0,
            radius: 9.0.into(),
        },
        icon: MUTED,
        placeholder: FAINT,
        value: TEXT,
        selection: ACCENT_SOFT,
    }
}

pub fn seffaf_girdi(_t: &Theme, _durum: text_input::Status) -> text_input::Style {
    text_input::Style {
        background: Background::Color(Color::TRANSPARENT),
        border: Border {
            color: Color::TRANSPARENT,
            width: 0.0,
            radius: 0.0.into(),
        },
        icon: MUTED,
        placeholder: FAINT,
        value: TEXT,
        selection: ACCENT_SOFT,
    }
}

/// kompozitor kutusu
pub fn kompozitor() -> container::Style {
    container::Style {
        background: Some(Background::Color(PANEL2)),
        border: Border {
            color: LINE2,
            width: 1.0,
            radius: 14.0.into(),
        },
        text_color: None,
        shadow: yumusak_golge(),
    }
}

pub fn editor() -> container::Style {
    container::Style {
        background: Some(Background::Color(PANEL2)),
        border: Border {
            color: LINE,
            width: 1.0,
            radius: 10.0.into(),
        },
        text_color: None,
        shadow: Shadow::default(),
    }
}

/// sohbet balonlari
pub fn kullanici_balonu() -> container::Style {
    container::Style {
        background: Some(Background::Color(PANEL3)),
        border: Border {
            color: LINE,
            width: 1.0,
            radius: 14.0.into(),
        },
        text_color: None,
        shadow: Shadow::default(),
    }
}

pub fn asistan_alani() -> container::Style {
    container::Style {
        background: Some(Background::Color(Color::TRANSPARENT)),
        border: Border::default(),
        text_color: None,
        shadow: Shadow::default(),
    }
}

/// cercevesiz serit zemini (ust bar / durum cubugu)
pub fn serit_zemin() -> container::Style {
    container::Style {
        background: Some(Background::Color(BG2)),
        border: Border::default(),
        text_color: None,
        shadow: Shadow::default(),
    }
}

/// metin duzenleyici (text_editor) stili
pub fn editor_stil(_t: &Theme, durum: text_editor::Status) -> text_editor::Style {
    let kenar = match durum {
        text_editor::Status::Focused { .. } => LINE2,
        text_editor::Status::Hovered => LINE2,
        _ => LINE,
    };
    text_editor::Style {
        background: Background::Color(PANEL2),
        border: Border {
            color: kenar,
            width: 1.0,
            radius: 10.0.into(),
        },
        icon: MUTED,
        placeholder: FAINT,
        value: TEXT,
        selection: ACCENT_SOFT,
    }
}

/// kaydirma cubugu: ince, koyu
pub fn kaydirma(_t: &Theme, _durum: scrollable::Status) -> scrollable::Style {
    let ray = scrollable::Rail {
        background: None,
        border: Border::default(),
        scroller: scrollable::Scroller {
            color: Color::from_rgb(55.0 / 255.0, 55.0 / 255.0, 65.0 / 255.0),
            border: Border {
                color: Color::TRANSPARENT,
                width: 0.0,
                radius: 4.0.into(),
            },
        },
    };
    scrollable::Style {
        container: container::Style::default(),
        vertical_rail: ray,
        horizontal_rail: ray,
        gap: None,
    }
}
